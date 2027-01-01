import type { Container, IJobQueue, JobHandler } from "@vepr/core";
import type { IAuthNotificationService } from "../notifications/contracts.js";
import type { AuthNotificationStore } from "../notifications/notification.store.js";
import type { QueuedAuthNotification } from "../notifications/types.js";
import type { ResolvedAuthConfig } from "../strategies/config.js";
import {
  AUTH_JOBS,
  AUTH_MAINTENANCE_SCHEDULER,
  AUTH_MAINTENANCE_SERVICE,
  AUTH_NOTIFICATION_STORE,
  AUTH_OUTBOX_SERVICE,
  type AuthJobName,
  type MaintenanceRunJobPayload,
  NonRetryableAuthJobError,
  type SendAuthNotificationJobPayload,
} from "./contracts.js";
import type { AuthMaintenanceScheduler } from "./maintenance.scheduler.js";
import type { AuthMaintenanceService } from "./maintenance.service.js";
import type { AuthOutboxService } from "./outbox.service.js";

export interface AuthJobRuntime {
  container: Container;
  config: ResolvedAuthConfig;
}

const registrations = new WeakMap<
  IJobQueue,
  { runtime: AuthJobRuntime; names: AuthJobName[] }
>();

const NOTIFICATION_LOCK_TIMEOUT_MS = 300_000;

async function fallbackDeliver(
  service: IAuthNotificationService,
  notification: QueuedAuthNotification,
): Promise<boolean> {
  const code = String(notification.data.code ?? "");
  switch (notification.kind) {
    case "verification_email":
      await service.sendVerificationEmail(notification.recipient, code);
      return true;
    case "password_reset":
      await service.sendPasswordReset(notification.recipient, code);
      return true;
    case "recovery_code":
      await service.sendRecoveryCode(notification.recipient, code);
      return true;
    case "two_factor_code":
      if (service.send2FACode) {
        await service.send2FACode(notification.recipient, code);
        return true;
      }
      return false;
    default:
      return false;
  }
}

/**
 * Registers all @vepr/auth JobQueue handlers. Calling this again for the same
 * queue instance updates the runtime and does not register duplicate handlers.
 */
export function registerAuthJobHandlers(
  queue: IJobQueue,
  runtime: AuthJobRuntime,
): AuthJobName[] {
  const existing = registrations.get(queue);
  if (existing) {
    existing.runtime = runtime;
    return [...existing.names];
  }

  const registration = { runtime, names: [] as AuthJobName[] };
  registrations.set(queue, registration);

  const register = (
    name: AuthJobName,
    handler: (payload: any) => Promise<void>,
  ) => {
    const wrapped: JobHandler<any> = async (payload) => {
      try {
        await handler(payload);
      } catch (error) {
        if (error instanceof NonRetryableAuthJobError) {
          console.warn(
            `[vepr:auth] Job "${name}" ended without retry: ${error.message}`,
          );
          return;
        }
        throw error;
      }
    };
    queue.registerHandler(name, wrapped);
    registration.names.push(name);
  };

  register(AUTH_JOBS.NOTIFICATION_SEND, async (raw) => {
    const payload = (raw ?? {}) as SendAuthNotificationJobPayload;
    if (typeof payload.notificationId !== "string" || !payload.notificationId) {
      throw new NonRetryableAuthJobError(
        "auth.notification.send requires notificationId",
      );
    }
    const { container } = registration.runtime;
    const store = await container.resolve<AuthNotificationStore>(
      AUTH_NOTIFICATION_STORE,
    );
    const claim = await store.claimForDelivery(
      payload.notificationId,
      NOTIFICATION_LOCK_TIMEOUT_MS,
    );
    if (claim.status !== "claimed") {
      // Already sent, currently busy, missing or corrupt: no work to retry.
      return;
    }

    const service = container.has(Symbol.for("vepr:auth:notification-service"))
      ? await container.resolve<IAuthNotificationService>(
          Symbol.for("vepr:auth:notification-service"),
        )
      : undefined;

    try {
      if (!service) {
        await store.markSkipped(
          payload.notificationId,
          "No auth notification service registered",
        );
        return;
      }
      if (typeof service.deliverNotification === "function") {
        await service.deliverNotification(claim.notification);
      } else {
        const delivered = await fallbackDeliver(service, claim.notification);
        if (!delivered) {
          await store.markSkipped(
            payload.notificationId,
            `Notification kind "${claim.notification.kind}" is not supported by the registered notification service`,
          );
          return;
        }
      }
      await store.markSent(payload.notificationId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await store.markRetry(payload.notificationId, message);
      throw error;
    }
  });

  register(AUTH_JOBS.SESSIONS_CLEANUP, async () => {
    const maintenance =
      await registration.runtime.container.resolve<AuthMaintenanceService>(
        AUTH_MAINTENANCE_SERVICE,
      );
    await maintenance.cleanupSessions();
  });

  register(AUTH_JOBS.TOKENS_CLEANUP, async () => {
    const maintenance =
      await registration.runtime.container.resolve<AuthMaintenanceService>(
        AUTH_MAINTENANCE_SERVICE,
      );
    await maintenance.cleanupTokens();
  });

  register(AUTH_JOBS.MAINTENANCE_RUN, async (raw) => {
    const payload = (raw ?? {}) as MaintenanceRunJobPayload;
    const { container } = registration.runtime;
    const maintenance = await container.resolve<AuthMaintenanceService>(
      AUTH_MAINTENANCE_SERVICE,
    );
    let completed = false;
    try {
      await maintenance.runAll();
      completed = true;
    } finally {
      if (completed && typeof payload.scheduledFor === "number") {
        const scheduler = await container.resolve<AuthMaintenanceScheduler>(
          AUTH_MAINTENANCE_SCHEDULER,
        );
        await scheduler.completeSlot(payload.scheduledFor);
      }
    }
  });

  register(AUTH_JOBS.OUTBOX_DISPATCH, async () => {
    const outbox =
      await registration.runtime.container.resolve<AuthOutboxService>(
        AUTH_OUTBOX_SERVICE,
      );
    const result = await outbox.flushPending();
    if (result.failed > 0) {
      console.warn(
        `[vepr:auth] Outbox dispatch job finished with ${result.failed} failed row(s); rows stay pending for recovery.`,
      );
    }
  });

  return [...registration.names];
}

export function getRegisteredAuthJobNames(queue: IJobQueue): AuthJobName[] {
  return [...(registrations.get(queue)?.names ?? [])];
}
