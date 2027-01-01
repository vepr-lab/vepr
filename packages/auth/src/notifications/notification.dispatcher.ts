import {
  AUTH_JOBS,
  type SendAuthNotificationJobPayload,
} from "../background/contracts.js";
import type { AuthOutboxService } from "../background/outbox.service.js";
import type { ResolvedAuthConfig } from "../strategies/config.js";
import type { AuthNotificationStore } from "./notification.store.js";
import type { AuthNotificationInput, AuthNotificationKind } from "./types.js";

/**
 * Persists a notification (encrypted payload) and records a job in the
 * transactional outbox. Queue payloads contain only the notification id.
 */
export class AuthNotificationDispatcher {
  constructor(
    private readonly store: AuthNotificationStore,
    private readonly outbox: AuthOutboxService,
    private readonly config: ResolvedAuthConfig,
  ) {}

  public async enqueue(
    kind: AuthNotificationKind,
    input: AuthNotificationInput,
  ): Promise<string | null> {
    if (!this.config.background.enabled) return null;
    if (!this.config.notifications.enabled) return null;

    const record = await this.store.create(kind, {
      recipient: input.recipient,
      data: input.data,
      dedupeKey: input.dedupeKey ?? null,
      locale: input.locale,
    });
    if (!record) return null;

    const payload: SendAuthNotificationJobPayload = {
      notificationId: record.id,
    };
    const options = this.config.background.jobs.notification;
    await this.outbox.enqueue(
      AUTH_JOBS.NOTIFICATION_SEND,
      payload as unknown as Record<string, any>,
      {
        maxRetries: options.maxRetries,
        backoffMs: options.backoffMs,
        delayMs: options.delayMs,
      },
      `notification:${record.id}`,
    );
    return record.id;
  }
}
