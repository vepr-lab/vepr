export type AuthNotificationKind =
  | "verification_email"
  | "password_reset"
  | "recovery_code"
  | "two_factor_code"
  | "account_registered"
  | "password_changed"
  | "email_changed"
  | "email_verified"
  | "new_login"
  | "suspicious_login"
  | "identity_linked"
  | "identity_unlinked"
  | "session_revoked";

export interface AuthNotificationInput {
  recipient: string;
  data: Record<string, any>;
  dedupeKey?: string | null;
  locale?: string;
}

export interface QueuedAuthNotification {
  id: string;
  kind: AuthNotificationKind;
  recipient: string;
  data: Record<string, any>;
  locale: string;
  createdAt: Date;
}

export interface AuthNotificationEnqueueOptions {
  recipient: string;
  data: Record<string, any>;
  dedupeKey?: string | null;
  locale?: string;
}

export interface AuthNotificationTemplate {
  subject: string;
  text?: string;
  html?: string;
}

export interface AuthNotificationQueuePort {
  enqueue(
    kind: AuthNotificationKind,
    input: AuthNotificationInput,
  ): Promise<string | null>;
}

export interface DefaultAuthNotificationServiceOptions {
  queue?: AuthNotificationQueuePort;
  templates?: Record<
    string,
    (data: Record<string, any>) => AuthNotificationTemplate
  >;
  locale?: string;
}

export const DEFAULT_NOTIFICATION_TEMPLATES: Record<
  AuthNotificationKind,
  (data: Record<string, any>) => AuthNotificationTemplate
> = {
  verification_email: (data) => ({
    subject: "Verify Email",
    text: `Verify your email address with your code: ${data.code ?? ""}`,
  }),
  password_reset: (data) => ({
    subject: "Password Reset",
    text: `Verify password reset with code: ${data.code ?? ""}`,
  }),
  recovery_code: (data) => ({
    subject: "Recovery Code",
    text: `Your recovery code is: ${data.code ?? ""}`,
  }),
  two_factor_code: (data) => ({
    subject: "Your 2FA Code",
    text: `Your verification code is: ${data.code ?? ""}. It will expire in 10 minutes.`,
  }),
  account_registered: (data) => ({
    subject: "Welcome to your account",
    text: `Hello${data.name ? ` ${data.name}` : ""}, your account has been created.`,
  }),
  password_changed: () => ({
    subject: "Your password was changed",
    text: "Your password was changed. If you did not do this, secure your account immediately.",
  }),
  email_changed: (data) => ({
    subject: "Your email address was changed",
    text: `Your email address was changed${data.email ? ` to ${data.email}` : ""}. If you did not do this, secure your account immediately.`,
  }),
  email_verified: () => ({
    subject: "Your email address was verified",
    text: "Your email address has been verified successfully.",
  }),
  new_login: (data) => ({
    subject: "New sign-in to your account",
    text: `A new sign-in to your account was detected${data.provider ? ` via ${data.provider}` : ""}.`,
  }),
  suspicious_login: (data) => ({
    subject: "Suspicious sign-in attempt",
    text: `We blocked a suspicious sign-in attempt${data.reason ? ` (${data.reason})` : ""}. If this was not you, change your password.`,
  }),
  identity_linked: (data) => ({
    subject: "New sign-in method linked",
    text: `A new sign-in method was linked to your account${data.providerId ? ` (${data.providerId})` : ""}.`,
  }),
  identity_unlinked: (data) => ({
    subject: "Sign-in method removed",
    text: `A sign-in method was removed from your account${data.providerId ? ` (${data.providerId})` : ""}.`,
  }),
  session_revoked: () => ({
    subject: "Sessions were revoked",
    text: "One or more sessions were revoked. If you did not do this, change your password.",
  }),
};

export function renderAuthNotificationTemplate(
  kind: AuthNotificationKind,
  data: Record<string, any>,
  overrides?: Record<
    string,
    (data: Record<string, any>) => AuthNotificationTemplate
  >,
): AuthNotificationTemplate {
  const custom = overrides?.[kind];
  if (custom) return custom(data);
  const fallback = DEFAULT_NOTIFICATION_TEMPLATES[kind];
  if (fallback) return fallback(data);
  return {
    subject: "Account notification",
    text: "There is a new notification about your account.",
  };
}
