import type { Token } from "@vepr/core";
import type {
  AuthNotificationEnqueueOptions,
  AuthNotificationKind,
  QueuedAuthNotification,
} from "./types.js";

/**
 * Port contract for authentication notifications (emails, SMS, security alerts).
 *
 * Decouples authentication use cases (password reset, email verification,
 * recovery codes) from specific transport providers (SMTP, SendGrid, SES, etc.).
 */
export interface IAuthNotificationService {
  /**
   * Sends an email verification request containing an OTP code.
   */
  sendVerificationEmail(email: string, code: string): Promise<void>;

  /**
   * Sends a password reset request containing an OTP code.
   */
  sendPasswordReset(email: string, code: string): Promise<void>;

  /**
   * Sends an initial or updated recovery code to the user.
   */
  sendRecoveryCode(email: string, code: string): Promise<void>;

  /**
   * Optional two-factor authentication challenge delivery.
   */
  send2FACode?(email: string, code: string): Promise<void>;

  /**
   * Queues a notification for background delivery. Implementations that do
   * not support queueing can omit it; the default service implements it.
   */
  enqueueNotification?(
    kind: AuthNotificationKind,
    options: AuthNotificationEnqueueOptions,
  ): Promise<string | null>;

  /**
   * Delivers a previously queued notification. Called by the auth notification
   * job handler in a worker process.
   */
  deliverNotification?(notification: QueuedAuthNotification): Promise<void>;
}

/**
 * IoC Token for the authentication notification port.
 */
export const AUTH_NOTIFICATION_SERVICE: Token<IAuthNotificationService> =
  Symbol.for("vepr:auth:notification-service");
