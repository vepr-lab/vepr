import { AppError, eventBus, Inject, Injectable } from "@vepr/core";
import {
  type IPasswordHasher,
  type ISecretCipher,
  type ITokenGenerator,
  PASSWORD_HASHER,
  SECRET_CIPHER,
  TOKEN_GENERATOR,
} from "../crypto/contracts.js";
import type { User } from "../entities.js";
import type { IdentityManager } from "../identity/identity.manager.js";
import {
  AUTH_NOTIFICATION_SERVICE,
  type IAuthNotificationService,
} from "../notifications/contracts.js";
import { type IUserRepository, USER_REPOSITORY } from "./user.repository.js";

@Injectable()
export class UserService {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: IUserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher?: IPasswordHasher,
    @Inject(TOKEN_GENERATOR) private readonly tokens?: ITokenGenerator,
    @Inject(SECRET_CIPHER) private readonly cipher?: ISecretCipher,
    @Inject(AUTH_NOTIFICATION_SERVICE)
    private readonly notifier?: IAuthNotificationService,
    private readonly identities?: IdentityManager,
  ) {}

  /**
   * Validates the username input.
   */
  public async verifyUsernameInput(username: string): Promise<boolean> {
    return (
      username.length > 3 &&
      username.length < 32 &&
      username.trim() === username
    );
  }

  /**
   * Checks whether the specified email is available for registration.
   */
  public async isEmailAvailable(email: string): Promise<boolean> {
    return await this.users.isEmailAvailable(email);
  }

  private requireHasher(): IPasswordHasher {
    if (!this.hasher) {
      throw AppError.BadRequest(
        "Password hashing is not configured for this application",
      );
    }
    return this.hasher;
  }

  private requireTokens(): ITokenGenerator {
    if (!this.tokens) {
      throw new Error("[vepr:auth] Token generator is not configured");
    }
    return this.tokens;
  }

  private requireCipher(): ISecretCipher {
    if (!this.cipher) {
      throw new Error("[vepr:auth] Secret cipher is not configured");
    }
    return this.cipher;
  }

  /**
   * Creates a new user with an initial recovery code and credentials identity.
   */
  public async createUser(
    email: string,
    username: string,
    password: string,
  ): Promise<User> {
    const passwordHash = await this.requireHasher().hash(password);
    const recoveryCode = this.requireTokens().generateRecoveryCode();
    const normalizedEmail = email.toLowerCase().trim();

    const user = await this.users.create({
      email: normalizedEmail,
      name: username,
      password: passwordHash,
      recoveryCode: this.requireCipher().encrypt(recoveryCode),
    });

    if (this.identities) {
      await this.identities.createIdentity({
        userId: user.id,
        strategyId: "credentials",
        providerId: null,
        providerUserId: normalizedEmail,
        secret: passwordHash,
        metadata: { email: normalizedEmail },
      });
    }

    await eventBus.publish("system:auth:user-created", {
      userId: user.id,
      email: user.email,
      name: user.name,
    });
    try {
      if (this.notifier) {
        await this.notifier.sendRecoveryCode(user.email, recoveryCode);
      }
    } catch (error: any) {
      console.warn(
        `[vepr:auth] Failed to send recovery code email to ${user.email}:`,
        error?.message || error,
      );
    }

    return user;
  }

  /**
   * Creates a new passwordless user from an OAuth provider.
   * The OAuth identity is linked separately by the OAuth strategy.
   */
  public async createOAuthUser(
    email: string,
    name: string,
    image?: string,
  ): Promise<User> {
    const recoveryCode = this.requireTokens().generateRecoveryCode();

    const user = await this.users.create({
      email: email.toLowerCase().trim(),
      name,
      image,
      emailVerifiedAt: new Date(),
      recoveryCode: this.requireCipher().encrypt(recoveryCode),
    });

    await eventBus.publish("system:auth:user-created", {
      userId: user.id,
      email: user.email,
      name: user.name,
    });

    return user;
  }

  /**
   * Returns a user by ID.
   */
  public async getUserById(userId: string): Promise<User | null> {
    return await this.users.findById(userId);
  }

  /**
   * Decrypts and returns the user's recovery code.
   */
  public async getUserRecoveryCode(userId: string): Promise<string> {
    const stored = await this.users.findRecoveryCode(userId);
    if (!stored) {
      throw AppError.BadRequest("Recovery code not found for user");
    }

    return this.requireCipher().decryptToString(stored);
  }

  /**
   * Generates and sets a new recovery code for the user.
   */
  public async resetUserRecoveryCode(userId: string): Promise<string> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw AppError.BadRequest("User not found");
    }

    const recoveryCode = this.requireTokens().generateRecoveryCode();
    await this.users.setRecoveryCode(
      userId,
      this.requireCipher().encrypt(recoveryCode),
    );

    try {
      if (this.notifier) {
        await this.notifier.sendRecoveryCode(user.email, recoveryCode);
      }
    } catch (error: any) {
      console.warn(
        `[vepr:auth] Failed to send recovery code email to ${user.email}:`,
        error?.message || error,
      );
    }

    return recoveryCode;
  }

  /**
   * Updates the user's password. The credentials identity is the
   * authoritative hash store; `users.password` is kept as a legacy shadow.
   */
  public async updateUserPassword(
    userId: string,
    password: string,
  ): Promise<void> {
    const passwordHash = await this.requireHasher().hash(password);
    const existingUser = await this.users.findById(userId);
    await this.users.update(userId, { password: passwordHash });

    if (this.identities) {
      const user = existingUser;
      if (user) {
        const identity = await this.identities.findIdentity(
          "credentials",
          user.email.toLowerCase().trim(),
          null,
        );
        if (identity) {
          await this.identities.updateSecret(identity.id, passwordHash);
        } else {
          await this.identities.createIdentity({
            userId,
            strategyId: "credentials",
            providerId: null,
            providerUserId: user.email.toLowerCase().trim(),
            secret: passwordHash,
            metadata: { email: user.email.toLowerCase().trim() },
          });
        }
      }
    }

    if (existingUser) {
      await eventBus.publish("system:auth:password-changed", {
        userId,
        email: existingUser.email,
      });
    }
  }

  /**
   * Updates the user's name.
   */
  public async updateUserName(userId: string, name: string): Promise<void> {
    await this.users.update(userId, { name });
  }

  /**
   * Updates the user's avatar image.
   */
  public async updateUserAvatar(userId: string, image: string): Promise<void> {
    await this.users.update(userId, { image });
  }

  /**
   * Updates the user's email and marks it as verified.
   */
  public async updateUserEmailAndSetEmailAsVerified(
    userId: string,
    email: string,
  ): Promise<void> {
    await this.users.update(userId, {
      email,
      emailVerifiedAt: new Date(),
    });
    await eventBus.publish("system:auth:email-changed", {
      userId,
      email,
    });
  }

  /**
   * Sets the user as email verified if the provided email matches.
   */
  public async setUserAsEmailVerifiedIfEmailMatches(
    userId: string,
    email: string,
  ): Promise<boolean> {
    const verified = await this.users.setEmailVerifiedIfEmailMatches(
      userId,
      email,
    );
    if (verified) {
      await eventBus.publish("system:auth:email-verified", {
        userId,
        email,
      });
    }
    return verified;
  }

  /**
   * Returns the user's password hash from the credentials identity,
   * with a fallback to the legacy `users.password` column.
   */
  public async getUserPasswordHash(userId: string): Promise<string | null> {
    if (this.identities) {
      const user = await this.users.findById(userId);
      if (!user) {
        throw AppError.BadRequest("User not found");
      }
      const identity = await this.identities.findIdentity(
        "credentials",
        user.email.toLowerCase().trim(),
        null,
      );
      if (identity?.secret) {
        return identity.secret;
      }
    }

    const hash = await this.users.findPasswordHash(userId);
    if (hash === undefined) {
      throw AppError.BadRequest("User not found");
    }

    return hash;
  }

  /**
   * Returns a user by email.
   */
  public async getUserFromEmail(email: string): Promise<User | null> {
    return await this.users.findByEmail(email);
  }

  /**
   * Persists the credentials hash on an existing identity.
   */
  public async setCredentialSecret(
    identityId: string,
    secret: string,
  ): Promise<void> {
    if (!this.identities) return;
    await this.identities.updateSecret(identityId, secret);
  }
}
