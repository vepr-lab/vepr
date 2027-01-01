import type { JobOptions } from "@vepr/core";

/** Job names registered by @vepr/auth on the @vepr/core JobQueue. */
export const AUTH_JOBS = {
  NOTIFICATION_SEND: "auth.notification.send",
  SESSIONS_CLEANUP: "auth.sessions.cleanup",
  TOKENS_CLEANUP: "auth.tokens.cleanup",
  MAINTENANCE_RUN: "auth.maintenance.run",
  OUTBOX_DISPATCH: "auth.outbox.dispatch",
} as const;

export type AuthJobName = (typeof AUTH_JOBS)[keyof typeof AUTH_JOBS];

export interface SendAuthNotificationJobPayload {
  notificationId: string;
}

export interface MaintenanceRunJobPayload {
  scheduledFor?: number;
}

export interface OutboxDispatchJobPayload {
  outboxId?: string;
}

export type AuthJobPayload =
  | SendAuthNotificationJobPayload
  | MaintenanceRunJobPayload
  | OutboxDispatchJobPayload;

export interface AuthOutboxEntry {
  id: string;
  jobName: string;
  payload: Record<string, any>;
  options: JobOptions;
  dedupeKey: string | null;
  attempts: number;
  availableAt: number;
  claimedUntil: number | null;
  dispatchedAt: Date | null;
  lastError: string | null;
  createdAt: Date;
}

export const AUTH_OUTBOX_SERVICE = Symbol.for("vepr:auth:outbox-service");
export const AUTH_MAINTENANCE_SERVICE = Symbol.for(
  "vepr:auth:maintenance-service",
);
export const AUTH_MAINTENANCE_SCHEDULER = Symbol.for(
  "vepr:auth:maintenance-scheduler",
);
export const AUTH_NOTIFICATION_STORE = Symbol.for(
  "vepr:auth:notification-store",
);
export const AUTH_NOTIFICATION_DISPATCHER = Symbol.for(
  "vepr:auth:notification-dispatcher",
);

/** Error that ends a job without retrying. */
export class NonRetryableAuthJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonRetryableAuthJobError";
  }
}
