import {
  CACHE_PROVIDER,
  eventBus,
  type ICacheProvider,
  Inject,
  Injectable,
} from "@vepr/core";
import type { AuthOutboxService } from "./background/outbox.service.js";
import { withAuthTransaction } from "./background/transaction.js";
import { type IPasswordHasher, PASSWORD_HASHER } from "./crypto/contracts.js";
import type {
  AuthResponse,
  LoginInput,
  RegisterInput,
  SessionFlags,
} from "./entities.js";
import { runAuthFlow } from "./extensibility/flows.js";
import {
  authValidators,
  performFullUserAugmentation,
} from "./extensibility/logic.js";
import type { IdentityManager } from "./identity/identity.manager.js";
import { validateLoginInput, validateRegisterInput } from "./policies.js";
import { SessionService } from "./sessions/session.service.js";
import { UserService } from "./users/user.service.js";
import { EmailVerificationService } from "./verification/verification.service.js";

export interface AuthServiceOptions {
  credentialsEnabled?: boolean;
  registrationEnabled?: boolean;
  emailVerificationEnabled?: boolean;
  strategyId?: string;
}

const DUMMY_HASH =
  "$2b$10$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuuabcdefghijk";

@Injectable()
export class AuthService {
  private failedAttempts = new Map<
    string,
    { count: number; expiresAt: number }
  >();

  private readonly credentialsEnabled: boolean;
  private readonly registrationEnabled: boolean;
  private readonly emailVerificationEnabled: boolean;

  constructor(
    @Inject(UserService) private userService: UserService,
    @Inject(SessionService) private sessionService: SessionService,
    @Inject(EmailVerificationService)
    private emailVerificationService?: EmailVerificationService,
    @Inject(PASSWORD_HASHER) private readonly hasher?: IPasswordHasher,
    @Inject(CACHE_PROVIDER) private readonly cache?: ICacheProvider,
    options?: AuthServiceOptions,
    private readonly identities?: IdentityManager,
    private readonly outbox?: AuthOutboxService,
  ) {
    this.credentialsEnabled = options?.credentialsEnabled ?? true;
    this.registrationEnabled = options?.registrationEnabled ?? true;
    this.emailVerificationEnabled = options?.emailVerificationEnabled ?? true;
  }

  private async isRateLimited(key: string): Promise<boolean> {
    if (this.cache) {
      const attempts = await this.cache.get<number>(`rl:${key}`);
      return (attempts ?? 0) >= 5;
    }
    const record = this.failedAttempts.get(key);
    if (!record) return false;
    if (Date.now() > record.expiresAt) {
      this.failedAttempts.delete(key);
      return false;
    }
    return record.count >= 5;
  }

  private async recordFailedAttempt(key: string): Promise<void> {
    if (this.cache) {
      const attempts = (await this.cache.get<number>(`rl:${key}`)) ?? 0;
      await this.cache.set(`rl:${key}`, attempts + 1, 15 * 60);
      return;
    }
    const record = this.failedAttempts.get(key);
    if (!record || Date.now() > record.expiresAt) {
      this.failedAttempts.set(key, {
        count: 1,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });
    } else {
      record.count++;
    }
  }

  private async clearFailedAttempts(key: string): Promise<void> {
    if (this.cache) {
      await this.cache.delete(`rl:${key}`);
      return;
    }
    this.failedAttempts.delete(key);
  }

  private requireHasher(): IPasswordHasher {
    if (!this.hasher) {
      throw new Error(
        "[vepr:auth] Password hasher is not configured. Enable the credentials strategy to use passwords.",
      );
    }
    return this.hasher;
  }

  /**
   * Sign In Logic
   */
  public async signIn(data: LoginInput): Promise<AuthResponse> {
    if (!this.credentialsEnabled) {
      return {
        status: "ERROR",
        message: "Credentials authentication is disabled",
      };
    }
    const validation = validateLoginInput(data);
    if (!validation.valid) {
      return { status: "ERROR", message: validation.message };
    }
    const { email, password } = data;
    const normalizedEmail = email.toLowerCase().trim();

    await runAuthFlow("credentials.login", "before", {
      flow: "credentials.login",
      strategyId: "credentials",
      email: normalizedEmail,
    });

    // Check rate limits for email and IP
    const ip = await this.sessionService.getIPAddress();
    const isEmailBlocked = await this.isRateLimited(
      `login:email:${normalizedEmail}`,
    );
    const isIpBlocked = ip ? await this.isRateLimited(`login:ip:${ip}`) : false;

    if (isEmailBlocked || isIpBlocked) {
      return {
        status: "ERROR",
        message:
          "Too many failed login attempts. Please try again in 15 minutes.",
      };
    }

    const hasher = this.requireHasher();

    let user = await this.userService.getUserFromEmail(normalizedEmail);
    let passwordHash: string | null = null;
    let identityId: string | undefined;

    if (this.identities) {
      const identity = await this.identities.findIdentity(
        "credentials",
        normalizedEmail,
        null,
      );
      if (identity) {
        identityId = identity.id;
        if (identity.secret) {
          passwordHash = identity.secret;
          if (!user) {
            user = await this.userService.getUserById(identity.userId);
          }
        }
      }
    }

    if (!user) {
      // Prevent timing attacks by running a dummy hash verification
      await hasher.verify(DUMMY_HASH, password);
      await this.recordFailedAttempt(`login:email:${normalizedEmail}`);
      if (ip) await this.recordFailedAttempt(`login:ip:${ip}`);
      return { status: "ERROR", message: "Invalid email or password" };
    }

    if (!passwordHash) {
      passwordHash = await this.userService.getUserPasswordHash(user.id);
    }

    if (!passwordHash || !(await hasher.verify(passwordHash, password))) {
      await this.recordFailedAttempt(`login:email:${normalizedEmail}`);
      if (ip) await this.recordFailedAttempt(`login:ip:${ip}`);
      return { status: "ERROR", message: "Invalid email or password" };
    }

    // Login succeeded - clear failed attempts
    await this.clearFailedAttempts(`login:email:${normalizedEmail}`);
    if (ip) await this.clearFailedAttempts(`login:ip:${ip}`);

    // Interception Layer
    for (const validator of authValidators) {
      const interception = await validator(user.id, {
        strategyId: "credentials",
      });
      if (interception) return interception;
    }

    const sessionFlags: SessionFlags = {};
    const sessionToken = await this.sessionService.generateSessionToken();
    const session = await this.sessionService.createSession(
      sessionToken,
      user.id,
      sessionFlags,
    );
    await this.sessionService.setSessionTokenCookie(
      sessionToken,
      session.expiresAt,
    );

    const fullUser = await performFullUserAugmentation(user);

    await eventBus.publish("system:auth:login", {
      session,
      user: fullUser,
    });

    await eventBus.publish("system:auth:session-created", {
      session,
      user: fullUser,
    });

    await runAuthFlow("credentials.login", "after", {
      flow: "credentials.login",
      strategyId: "credentials",
      email: normalizedEmail,
      userId: user.id,
      identityId,
      user: fullUser,
      session,
    });

    return {
      status: "SUCCESS",
      session: { ...session },
      user: { ...fullUser },
      token: sessionToken,
    };
  }

  /**
   * Sign Up Logic
   */
  public async signUp(data: RegisterInput): Promise<AuthResponse> {
    if (!this.credentialsEnabled) {
      return {
        status: "ERROR",
        message: "Credentials authentication is disabled",
      };
    }
    if (!this.registrationEnabled) {
      return {
        status: "ERROR",
        message: "Public registration is disabled",
      };
    }
    const validation = validateRegisterInput(data);
    if (!validation.valid) {
      return { status: "ERROR", message: validation.message };
    }
    const { email, password, username } = data;
    const normalizedEmail = email.toLowerCase().trim();

    await runAuthFlow("credentials.register", "before", {
      flow: "credentials.register",
      strategyId: "credentials",
      email: normalizedEmail,
    });

    const existingUser =
      await this.userService.getUserFromEmail(normalizedEmail);
    if (existingUser) {
      return {
        status: "ERROR",
        message: "Email address is already registered",
      };
    }

    const sessionToken = await this.sessionService.generateSessionToken();
    const sessionFlags: SessionFlags = {};

    const tx = await withAuthTransaction(async () => {
      const user = await this.userService.createUser(
        normalizedEmail,
        username,
        password,
      );

      const identity = this.identities
        ? await this.identities.findIdentity(
            "credentials",
            normalizedEmail,
            null,
          )
        : null;

      const session = await this.sessionService.createSession(
        sessionToken,
        user.id,
        sessionFlags,
      );
      await this.sessionService.setSessionTokenCookie(
        sessionToken,
        session.expiresAt,
      );

      if (this.emailVerificationEnabled && this.emailVerificationService) {
        await this.emailVerificationService.createEmailVerificationRequest(
          user.id,
          user.email,
        );
      }

      const fullUser = await performFullUserAugmentation(user);

      await eventBus.publish("system:auth:signup", {
        session,
        user: fullUser,
      });

      await eventBus.publish("system:auth:register", {
        session,
        user: fullUser,
      });

      await eventBus.publish("system:auth:session-created", {
        session,
        user: fullUser,
      });

      await runAuthFlow("credentials.register", "after", {
        flow: "credentials.register",
        strategyId: "credentials",
        email: normalizedEmail,
        userId: user.id,
        identityId: identity?.id,
        user: fullUser,
        session,
      });

      return { session, fullUser };
    });

    if (tx.committed) {
      await this.outbox?.flushIfNotInTransaction();
    }

    return {
      status: "SUCCESS",
      session: { ...tx.value.session },
      user: { ...tx.value.fullUser },
      token: sessionToken,
    };
  }

  /**
   * Finalize Login Logic (used by MFA/Interceptions)
   */
  public async finalizeLogin(
    userId: string,
    flags: SessionFlags = {},
  ): Promise<AuthResponse> {
    const user = await this.userService.getUserById(userId);
    if (!user) {
      return { status: "ERROR", message: "User not found" };
    }

    const sessionToken = await this.sessionService.generateSessionToken();
    const session = await this.sessionService.createSession(
      sessionToken,
      user.id,
      flags,
    );
    await this.sessionService.setSessionTokenCookie(
      sessionToken,
      session.expiresAt,
    );

    const fullUser = await performFullUserAugmentation(user);

    await eventBus.publish("system:auth:session-created", {
      session,
      user: fullUser,
    });

    return {
      status: "SUCCESS",
      session: { ...session },
      user: { ...fullUser },
      token: sessionToken,
    };
  }

  /**
   * Sign Out Logic
   */
  public async signOut(): Promise<void> {
    await this.sessionService.sessionSignOut();
  }
}
