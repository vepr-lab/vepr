import { AppError, eventBus } from "@vepr/core";
import type {
  AuthResponse,
  LoginInput,
  RegisterInput,
} from "../../entities.js";
import { runAuthFlow } from "../../extensibility/flows.js";
import type { ResolvedCredentialsConfig } from "../config.js";
import type {
  AuthStrategy,
  AuthStrategyCapabilities,
  AuthStrategyContext,
} from "../contracts.js";

export interface ChangePasswordInput {
  userId: string;
  currentPassword: string;
  newPassword: string;
  currentSessionId?: string;
}

/**
 * Credentials strategy: email/password registration, login and password
 * change. Password reset and email verification are tied to this strategy.
 */
export class CredentialsStrategy implements AuthStrategy {
  public readonly id = "credentials";
  public readonly type = "credentials";

  private context?: AuthStrategyContext;

  constructor(private readonly config: ResolvedCredentialsConfig) {}

  public get capabilities(): AuthStrategyCapabilities {
    return {
      login: this.config.enabled,
      registration: this.config.enabled && this.config.registration,
      password: this.config.enabled,
      passwordReset: this.config.enabled && this.config.passwordReset,
      emailVerification: this.config.enabled && this.config.emailVerification,
      passwordless: false,
      accountLinking: false,
    };
  }

  public async initialize(context: AuthStrategyContext): Promise<void> {
    this.context = context;
  }

  public async dispose(): Promise<void> {
    this.context = undefined;
  }

  private requireContext(): AuthStrategyContext {
    if (!this.context) {
      throw new Error(
        "[vepr:auth] Credentials strategy is not initialized. Use withAuth({ strategies: { credentials: { enabled: true } } }).",
      );
    }
    return this.context;
  }

  private assertEnabled(): void {
    if (!this.config.enabled) {
      throw AppError.BadRequest("Credentials strategy is disabled");
    }
  }

  public async authenticate(input: LoginInput): Promise<AuthResponse> {
    this.assertEnabled();
    const { services } = this.requireContext();
    if (!services.auth) {
      throw new Error("[vepr:auth] AuthService is not available");
    }
    return await services.auth.signIn(input);
  }

  public async register(input: RegisterInput): Promise<AuthResponse> {
    this.assertEnabled();
    if (!this.config.registration) {
      throw AppError.Forbidden("Public registration is disabled");
    }
    const { services } = this.requireContext();
    if (!services.auth) {
      throw new Error("[vepr:auth] AuthService is not available");
    }
    return await services.auth.signUp(input);
  }

  public async changePassword(input: ChangePasswordInput): Promise<void> {
    this.assertEnabled();
    const { services } = this.requireContext();
    const hasher = services.hasher;
    if (!hasher) {
      throw new Error("[vepr:auth] Password hasher is not available");
    }

    const hash = await services.users.getUserPasswordHash(input.userId);
    if (!hash || !(await hasher.verify(hash, input.currentPassword))) {
      throw AppError.BadRequest("Invalid current password");
    }
    if (!(await hasher.validateStrength(input.newPassword))) {
      throw AppError.BadRequest(
        "New password does not meet strength requirements",
      );
    }

    const identity = await services.identities.findIdentity(
      "credentials",
      (await services.users.getUserById(input.userId))?.email
        .toLowerCase()
        .trim() ?? "",
      null,
    );

    const baseContext = {
      flow: "credentials.password-change" as const,
      strategyId: "credentials" as const,
      userId: input.userId,
      identityId: identity?.id,
    };

    await runAuthFlow("credentials.password-change", "before", baseContext);
    await services.users.updateUserPassword(input.userId, input.newPassword);

    const updatedIdentity = identity
      ? identity
      : await services.identities.findIdentity(
          "credentials",
          (await services.users.getUserById(input.userId))?.email
            .toLowerCase()
            .trim() ?? "",
          null,
        );
    if (updatedIdentity) {
      const newHash = await services.users.getUserPasswordHash(input.userId);
      if (newHash) {
        await services.identities.updateSecret(updatedIdentity.id, newHash);
      }
    }

    await runAuthFlow("credentials.password-change", "after", baseContext);

    if (services.sessions && input.currentSessionId) {
      await services.sessions.invalidateOtherSessions(
        input.userId,
        input.currentSessionId,
      );
    }
    await eventBus.publish("system:auth:password-reset:completed", {
      userId: input.userId,
    });
  }

  /** Begins a password reset flow for a user. */
  public async requestPasswordReset(input: {
    token: string;
    userId: string;
    email: string;
  }): Promise<AuthResponse | Record<string, any>> {
    this.assertEnabled();
    if (!this.config.passwordReset) {
      throw AppError.Forbidden("Password reset is disabled");
    }
    const { services } = this.requireContext();
    if (!services.passwordReset) {
      throw new Error("[vepr:auth] PasswordResetService is not available");
    }
    return await services.passwordReset.createPasswordResetSession(
      input.token,
      input.userId,
      input.email,
    );
  }
}
