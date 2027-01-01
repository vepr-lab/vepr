export type UserRole = "user" | "admin" | string;
export type UserPermission = string;

export interface User {
  id: string;
  email: string;
  name: string;
  password: string | null;
  image: string | null;
  recovery_code: any;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date | null;
  [key: string]: any;
}

export interface Session {
  id: string;
  userId?: string;
  user_id?: string;
  metadata?: Record<string, any> | null;
  expiresAt: Date;
  expires_at?: Date;
  createdAt?: Date;
  created_at?: Date;
  updatedAt?: Date | null;
  updated_at?: Date | null;
  [key: string]: any;
}

export interface PasswordResetSession {
  id: string;
  email: string;
  code: string;
  emailVerified?: boolean | null;
  email_verified?: boolean | null;
  userId: string;
  user_id?: string;
  expiresAt: Date;
  expires_at?: Date;
  createdAt?: Date;
  created_at?: Date;
  updatedAt?: Date | null;
  updated_at?: Date | null;
  [key: string]: any;
}

/**
 * Represents a user with all potential extensions.
 * Use this type in UI components that require data added by modules.
 */
export type FullUser = User &
  Record<string, any> & {
    roles: UserRole[];
    permissions: UserPermission[];
  };

/**
 * Basic session context.
 */
export interface AuthSession {
  session: Session | null;
  user: FullUser | null;
}

export interface SessionFlags {
  [key: string]: any;
}

export type UserSession = {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  isCurrent: boolean;
  [key: string]: any;
};

export type AuthResponse =
  | {
      status: "SUCCESS";
      session: Session;
      user: FullUser;
      token?: string;
      redirect?: string;
    }
  | {
      status: "CHALLENGE_REQUIRED";
      type: string;
      userId: string;
      tempToken?: string;
      redirect?: string;
    }
  | { status: "ERROR"; message: string; redirect?: string };

export interface PasswordResetAuthSession {
  session: PasswordResetSession | null;
  user: FullUser | null;
}

/**
 * Configuration of public and private authentication route URLs.
 */
export interface LoginInput {
  email: string;
  password: string;
  remember?: boolean;
}

export interface RegisterInput {
  username: string;
  email: string;
  password: string;
  terms: boolean;
}

export interface AuthRoutesConfig {
  /** Sign in / login page URL. Default: "/signin" */
  signIn: string;
  /** Sign up / registration page URL. Default: "/signup" */
  signUp: string;
  /** Forgot password page URL. Default: "/forgot-password" */
  forgotPassword: string;
  /** Reset password page URL. Default: "/reset-password" */
  resetPassword: string;
  /** Email verification page URL. Default: "/verify-email" */
  verifyEmail: string;
  /** Redirect target after successful login. Default: "/" */
  afterLogin: string;
  /** Redirect target after logout. Default: "/signin" */
  afterLogout: string;
}

export const DEFAULT_AUTH_ROUTES: AuthRoutesConfig = {
  signIn: "/signin",
  signUp: "/signup",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  verifyEmail: "/verify-email",
  afterLogin: "/",
  afterLogout: "/signin",
};

/**
 * Account-level user representation. It does not require a password,
 * an OAuth provider id, or any specific authentication strategy.
 */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
  emailVerifiedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date | null;
  [key: string]: any;
}

export interface CredentialsStrategyConfig {
  enabled?: boolean;
  registration?: boolean;
  passwordReset?: boolean;
  emailVerification?: boolean;
}

export interface OAuthProviderConfig {
  enabled?: boolean;
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
  scopes?: string[];
  issuer?: string;
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  userInfoEndpoint?: string;
  jwksUri?: string;
  /** Override OIDC detection for custom providers. */
  oidc?: boolean;
  /** Extra query parameters added to the authorization URL. */
  authorizationParams?: Record<string, string>;
  /** Optional custom profile mapping. */
  mapProfile?: (profile: Record<string, any>) =>
    | Promise<{
        providerUserId: string;
        email?: string | null;
        name?: string | null;
        image?: string | null;
        emailVerified?: boolean;
      }>
    | {
        providerUserId: string;
        email?: string | null;
        name?: string | null;
        image?: string | null;
        emailVerified?: boolean;
      };
}

export interface OAuthStrategyConfig {
  enabled?: boolean;
  providers?: Record<string, OAuthProviderConfig>;
  /** Injectable fetch implementation (defaults to global fetch). */
  fetch?: typeof fetch;
}

export interface AuthStrategiesConfig {
  credentials?: CredentialsStrategyConfig;
  oauth?: OAuthStrategyConfig;
  [strategyId: string]: Record<string, any> | undefined;
}

export interface AuthJobRetryConfig {
  maxRetries?: number;
  backoffMs?: number;
  delayMs?: number;
}

export interface AuthBackgroundConfig {
  /** Enables background dispatch, outbox and job handlers (default: true). */
  enabled?: boolean;
  outbox?: {
    batchSize?: number;
    lockTimeoutMs?: number;
    retryDelayMs?: number;
    maxRetryDelayMs?: number;
  };
  jobs?: {
    notification?: AuthJobRetryConfig;
    maintenance?: AuthJobRetryConfig;
    outboxDispatch?: AuthJobRetryConfig;
  };
  maintenance?: {
    enabled?: boolean;
    intervalMs?: number;
    sessionsCleanup?: boolean;
    tokensCleanup?: boolean;
    lockTimeoutMs?: number;
    notificationRetentionDays?: number;
  };
}

export interface AuthNotificationTemplateConfig {
  subject: string;
  text?: string;
  html?: string;
}

export interface AuthNotificationsConfig {
  enabled?: boolean;
  securityAlerts?: boolean;
  newLoginAlerts?: boolean;
  loginAlertWindowSeconds?: number;
  suspiciousLoginWindowSeconds?: number;
  locale?: string;
  retentionDays?: number;
  templates?: Record<
    string,
    (data: Record<string, any>) => AuthNotificationTemplateConfig
  >;
}

export interface AuthConfig {
  routes?: Partial<AuthRoutesConfig>;
  /**
   * Whether to automatically run auth database migrations during AuthServiceProvider.boot().
   * Defaults to `true` when database connection is initialized.
   */
  autoMigrate?: boolean;
  /** Shared session configuration. */
  sessions?: {
    enabled?: boolean;
  };
  /** Strategy configuration. Only enabled strategies are initialized. */
  strategies?: AuthStrategiesConfig;
  /** Background processing through the @vepr/core JobQueue. */
  background?: AuthBackgroundConfig;
  /** Notification delivery and security alert configuration. */
  notifications?: AuthNotificationsConfig;
}

export type AuthEventPayloads = {
  /**
   * Emitted after password/base credentials are verified,
   * but BEFORE the final session is created.
   * Listeners can return a "veto" to require additional factors.
   */
  "system:auth:validate-factors": {
    userId: string;
    email: string;
  };

  /**
   * Emitted after a full session is successfully created.
   */
  "system:auth:session-created": {
    session: Session;
    user: User;
  };

  "system:auth:login": {
    session: Session;
    user: User;
  };

  /**
   * Emitted after a new user record is created (standard or OAuth).
   */
  "system:auth:user-created": {
    userId: string;
    email: string;
    name: string;
  };

  /**
   * Emitted after a new user successfully signs up.
   */
  "system:auth:signup": {
    session: Session;
    user: User;
  };

  /**
   * Emitted after a new user successfully registers (alias of system:auth:signup).
   */
  "system:auth:register": {
    session: Session;
    user: User;
  };

  /**
   * Emitted after a user signs out.
   */
  "system:auth:signed-out": {
    user: User;
  };

  /**
   * Emitted when a password reset is requested.
   */
  "system:auth:password-reset:requested": {
    userId?: string;
    email: string;
    code?: string;
  };

  /**
   * Emitted when a password has been successfully reset.
   */
  "system:auth:password-reset:completed": {
    userId: string;
  };

  /**
   * Emitted when a verification email is sent.
   */
  "system:auth:verification-requested": {
    userId?: string;
    email: string;
    code?: string;
  };

  /**
   * Emitted when a user successfully verifies their email.
   */
  "system:auth:email-verified": {
    userId: string;
    email: string;
  };

  /**
   * Emitted when a recovery code is generated or reset.
   */
  "system:auth:recovery-code:generated": {
    email: string;
    recoveryCode: string;
  };

  /**
   * Emitted when a two-factor authentication challenge code is requested.
   */
  "system:auth:2fa-code:requested": {
    email: string;
    code: string;
  };

  /** Emitted after a password is changed through a credentials flow. */
  "system:auth:password-changed": {
    userId: string;
    email: string;
  };

  /** Emitted after a user email address changes. */
  "system:auth:email-changed": {
    userId: string;
    email: string;
  };

  /** Emitted when a login is blocked or looks suspicious. */
  "system:auth:suspicious-login": {
    email: string;
    reason: string;
  };

  /** Emitted when an authentication identity is linked to a user. */
  "system:auth:identity-linked": {
    userId: string;
    strategyId: string;
    providerId: string | null;
    identityId: string;
  };

  /** Emitted when an authentication identity is unlinked from a user. */
  "system:auth:identity-unlinked": {
    userId: string;
    strategyId: string;
    providerId: string | null;
    identityId: string;
  };

  /** Emitted when user sessions are revoked. */
  "system:auth:session-revoked": {
    userId: string;
    scope: string;
  };

  /** Emitted after a notification is successfully delivered. */
  "system:auth:notification-delivered": {
    kind: string;
    recipient: string;
  };
};
