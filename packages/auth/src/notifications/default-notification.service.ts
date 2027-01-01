import type { IEventBus } from "@vepr/core";
import type { IAuthNotificationService } from "./contracts.js";
import {
  type AuthNotificationEnqueueOptions,
  type AuthNotificationKind,
  type DefaultAuthNotificationServiceOptions,
  type QueuedAuthNotification,
  renderAuthNotificationTemplate,
} from "./types.js";

export interface IMailerLike {
  sendMail(message: {
    to: string;
    subject: string;
    text?: string;
    html?: string;
  }): Promise<void>;
}

export type MailerResolver = () =>
  | Promise<IMailerLike | undefined>
  | IMailerLike
  | undefined;
export type EventBusResolver = () =>
  | Promise<IEventBus | undefined>
  | IEventBus
  | undefined;

/**
 * Default implementation of the authentication notification port.
 *
 * Without queue options it delivers directly through the resolved mailer and
 * publishes the legacy auth events. When a queue port is provided (the
 * standard provider wiring), the legacy send methods enqueue a notification
 * row and return without waiting for transport delivery. Actual delivery runs
 * in the `auth.notification.send` JobQueue handler through
 * `deliverNotification`.
 */
export class DefaultAuthNotificationService
  implements IAuthNotificationService
{
  constructor(
    private readonly mailerResolver?: MailerResolver,
    private readonly eventBusResolver?: EventBusResolver,
    private readonly options: DefaultAuthNotificationServiceOptions = {},
  ) {}

  private async getMailer(): Promise<IMailerLike | undefined> {
    if (!this.mailerResolver) return undefined;
    return await this.mailerResolver();
  }

  private async getEventBus(): Promise<IEventBus | undefined> {
    if (!this.eventBusResolver) return undefined;
    return await this.eventBusResolver();
  }

  public async enqueueNotification(
    kind: AuthNotificationKind,
    options: AuthNotificationEnqueueOptions,
  ): Promise<string | null> {
    if (!this.options.queue) {
      await this.deliverNotification({
        id: `direct:${kind}`,
        kind,
        recipient: options.recipient,
        data: options.data,
        locale: options.locale ?? this.options.locale ?? "en",
        createdAt: new Date(),
      });
      return null;
    }
    return await this.options.queue.enqueue(kind, {
      recipient: options.recipient,
      data: options.data,
      dedupeKey: options.dedupeKey,
      locale: options.locale ?? this.options.locale ?? "en",
    });
  }

  private async queueOrDeliver(
    kind: AuthNotificationKind,
    recipient: string,
    data: Record<string, any>,
  ): Promise<void> {
    if (this.options.queue) {
      await this.options.queue.enqueue(kind, { recipient, data });
      return;
    }
    await this.deliverNotification({
      id: `direct:${kind}`,
      kind,
      recipient,
      data,
      locale: this.options.locale ?? "en",
      createdAt: new Date(),
    });
  }

  /**
   * Delivers one notification through the mailer, or logs only safe metadata
   * when no mailer is configured. Secrets are never written to logs.
   */
  public async deliverNotification(
    notification: QueuedAuthNotification,
  ): Promise<void> {
    const template = renderAuthNotificationTemplate(
      notification.kind,
      notification.data,
      this.options.templates,
    );

    const mailer = await this.getMailer();
    if (mailer) {
      await mailer.sendMail({
        to: notification.recipient,
        subject: template.subject,
        text: template.text,
        html: template.html,
      });
    } else {
      console.info(
        `[vepr:auth] Notification "${notification.kind}" for ${notification.recipient} was not sent (no mailer configured).`,
      );
    }

    const eventBus = await this.getEventBus();
    if (!eventBus) return;

    const data = notification.data;
    if (notification.kind === "verification_email") {
      await eventBus.publish("system:auth:verification-requested", {
        email: notification.recipient,
        code: data.code,
      });
    } else if (notification.kind === "password_reset") {
      await eventBus.publish("system:auth:password-reset:requested", {
        email: notification.recipient,
        code: data.code,
      });
    } else if (notification.kind === "recovery_code") {
      await eventBus.publish("system:auth:recovery-code:generated", {
        email: notification.recipient,
        recoveryCode: data.code,
      });
    } else if (notification.kind === "two_factor_code") {
      await eventBus.publish("system:auth:2fa-code:requested", {
        email: notification.recipient,
        code: data.code,
      });
    } else {
      await eventBus.publish("system:auth:notification-delivered", {
        kind: notification.kind,
        recipient: notification.recipient,
      });
    }
  }

  async sendVerificationEmail(email: string, code: string): Promise<void> {
    await this.queueOrDeliver("verification_email", email, { code });
  }

  async sendPasswordReset(email: string, code: string): Promise<void> {
    await this.queueOrDeliver("password_reset", email, { code });
  }

  async sendRecoveryCode(email: string, code: string): Promise<void> {
    await this.queueOrDeliver("recovery_code", email, { code });
  }

  async send2FACode(email: string, code: string): Promise<void> {
    await this.queueOrDeliver("two_factor_code", email, { code });
  }
}
