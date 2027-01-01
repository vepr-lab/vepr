import type { IEventBus, SystemEvent } from "@vepr/core";
import type { ResolvedAuthConfig } from "../strategies/config.js";
import type { UserService } from "../users/user.service.js";
import type { AuthNotificationDispatcher } from "./notification.dispatcher.js";

function timeBucket(now: number, windowSeconds: number): number {
  return Math.floor(now / Math.max(1, windowSeconds * 1000));
}

/**
 * Translates confirmed auth domain events into queued notifications.
 * Events carry no ported secrets except the legacy code events published on
 * delivery; notification payloads with codes are created explicitly by the
 * flows that generate them.
 */
export class AuthNotificationEventSubscriber {
  private unsubscribers: Array<() => void> = [];

  constructor(
    private readonly dispatcher: AuthNotificationDispatcher,
    private readonly users: UserService,
    private readonly config: ResolvedAuthConfig,
  ) {}

  public subscribe(eventBus: IEventBus): () => void {
    this.unsubscribe();
    if (!this.config.notifications.enabled) return () => {};

    const on = (
      eventType: string,
      handler: (event: SystemEvent<any>) => Promise<void>,
    ) => {
      const unsubscribe = eventBus.subscribe(
        eventType,
        `vepr:auth:notifications:${eventType}`,
        async (event) => {
          try {
            await handler(event);
          } catch (error: any) {
            console.error(
              `[vepr:auth] Notification event handler failed for "${eventType}":`,
              error?.message || error,
            );
          }
        },
      );
      this.unsubscribers.push(unsubscribe);
    };

    const notifications = this.config.notifications;

    on("system:auth:user-created", async (event) => {
      const payload = event.payload ?? {};
      if (!payload.email) return;
      await this.dispatcher.enqueue("account_registered", {
        recipient: payload.email,
        data: { name: payload.name, userId: payload.userId },
        dedupeKey: `account_registered:${payload.userId}`,
      });
    });

    on("system:auth:login", async (event) => {
      if (!notifications.securityAlerts || !notifications.newLoginAlerts)
        return;
      const payload = event.payload ?? {};
      const userId = payload.user?.id ?? payload.session?.userId;
      const email = payload.user?.email;
      if (!userId || !email) return;
      const bucket = timeBucket(
        Date.now(),
        notifications.loginAlertWindowSeconds,
      );
      await this.dispatcher.enqueue("new_login", {
        recipient: email,
        data: { userId, provider: payload.provider ?? null },
        dedupeKey: `new_login:${userId}:${bucket}`,
      });
    });

    on("system:auth:suspicious-login", async (event) => {
      if (!notifications.securityAlerts) return;
      const payload = event.payload ?? {};
      if (!payload.email) return;
      const user = await this.users.getUserFromEmail(
        String(payload.email).toLowerCase().trim(),
      );
      if (!user) return;
      const bucket = timeBucket(
        Date.now(),
        notifications.suspiciousLoginWindowSeconds,
      );
      await this.dispatcher.enqueue("suspicious_login", {
        recipient: user.email,
        data: { userId: user.id, reason: payload.reason ?? "suspicious" },
        dedupeKey: `suspicious_login:${user.id}:${bucket}`,
      });
    });

    on("system:auth:password-changed", async (event) => {
      if (!notifications.securityAlerts) return;
      const payload = event.payload ?? {};
      if (!payload.email) return;
      const bucket = timeBucket(Date.now(), 1);
      await this.dispatcher.enqueue("password_changed", {
        recipient: payload.email,
        data: { userId: payload.userId },
        dedupeKey: `password_changed:${payload.userId}:${bucket}`,
      });
    });

    on("system:auth:email-changed", async (event) => {
      if (!notifications.securityAlerts) return;
      const payload = event.payload ?? {};
      if (!payload.email) return;
      const bucket = timeBucket(Date.now(), 1);
      await this.dispatcher.enqueue("email_changed", {
        recipient: payload.email,
        data: { userId: payload.userId, email: payload.email },
        dedupeKey: `email_changed:${payload.userId}:${bucket}`,
      });
    });

    on("system:auth:email-verified", async (event) => {
      if (!notifications.securityAlerts) return;
      const payload = event.payload ?? {};
      if (!payload.email) return;
      await this.dispatcher.enqueue("email_verified", {
        recipient: payload.email,
        data: { userId: payload.userId },
        dedupeKey: `email_verified:${payload.userId}:${payload.email}`,
      });
    });

    on("system:auth:identity-linked", async (event) => {
      if (!notifications.securityAlerts) return;
      const payload = event.payload ?? {};
      const user = payload.userId
        ? await this.users.getUserById(payload.userId)
        : null;
      if (!user) return;
      await this.dispatcher.enqueue("identity_linked", {
        recipient: user.email,
        data: {
          userId: user.id,
          strategyId: payload.strategyId,
          providerId: payload.providerId,
        },
        dedupeKey: `identity_linked:${payload.identityId}`,
      });
    });

    on("system:auth:identity-unlinked", async (event) => {
      if (!notifications.securityAlerts) return;
      const payload = event.payload ?? {};
      const user = payload.userId
        ? await this.users.getUserById(payload.userId)
        : null;
      if (!user) return;
      await this.dispatcher.enqueue("identity_unlinked", {
        recipient: user.email,
        data: {
          userId: user.id,
          strategyId: payload.strategyId,
          providerId: payload.providerId,
        },
        dedupeKey: `identity_unlinked:${payload.identityId}`,
      });
    });

    on("system:auth:session-revoked", async (event) => {
      if (!notifications.securityAlerts) return;
      const payload = event.payload ?? {};
      const user = payload.userId
        ? await this.users.getUserById(payload.userId)
        : null;
      if (!user) return;
      const bucket = timeBucket(Date.now(), 60);
      await this.dispatcher.enqueue("session_revoked", {
        recipient: user.email,
        data: { userId: user.id, scope: payload.scope },
        dedupeKey: `session_revoked:${user.id}:${bucket}`,
      });
    });

    return () => this.unsubscribe();
  }

  public unsubscribe(): void {
    for (const unsubscribe of this.unsubscribers) {
      try {
        unsubscribe();
      } catch {
        // ignore unsubscribe errors during shutdown
      }
    }
    this.unsubscribers = [];
  }
}
