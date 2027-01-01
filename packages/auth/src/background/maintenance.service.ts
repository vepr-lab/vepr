import { getKnex, isDatabaseInitialized } from "@vepr/orm";
import type { AuthNotificationStore } from "../notifications/notification.store.js";
import type { ResolvedAuthConfig } from "../strategies/config.js";
import type { AuthOutboxService } from "./outbox.service.js";

export interface CleanupResult {
  skipped?: boolean;
  deleted: number;
}

export interface MaintenanceRunResult {
  skipped?: boolean;
  outbox?: { dispatched: number; failed: number };
  sessions?: CleanupResult;
  tokens?: {
    skipped?: boolean;
    verificationRequests: number;
    passwordResetSessions: number;
    oauthStates: number;
    notifications: number;
  };
}

function iso(date: Date): string {
  return date.toISOString();
}

/**
 * Maintenance operations executed by auth background jobs. Cleanup never
 * replaces TTL validation: every session and token use still checks expiry.
 */
export class AuthMaintenanceService {
  constructor(
    private readonly outbox: AuthOutboxService,
    private readonly notifications: AuthNotificationStore,
    private readonly config: ResolvedAuthConfig,
  ) {}

  public async ensureStateRow(name: string): Promise<void> {
    if (!isDatabaseInitialized()) return;
    const db = getKnex() as any;
    const existing = await db("auth_maintenance_state")
      .where("name", name)
      .first();
    if (existing) return;
    try {
      await db("auth_maintenance_state").insert({
        name,
        next_run_at: 0,
        locked_until: null,
        updated_at: new Date().toISOString(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/unique|duplicate/i.test(message)) throw error;
    }
  }

  public async acquireLock(name: string, ttlMs: number): Promise<boolean> {
    if (!isDatabaseInitialized()) return false;
    await this.ensureStateRow(name);
    const db = getKnex() as any;
    const now = Date.now();
    const updated = await db("auth_maintenance_state")
      .where("name", name)
      .andWhere((qb: any) => {
        qb.whereNull("locked_until").orWhere("locked_until", "<", now);
      })
      .update({
        locked_until: now + ttlMs,
        updated_at: new Date(now).toISOString(),
      });
    return Number(updated) === 1;
  }

  public async releaseLock(name: string): Promise<void> {
    if (!isDatabaseInitialized()) return;
    const db = getKnex() as any;
    await db("auth_maintenance_state").where("name", name).update({
      locked_until: null,
      updated_at: new Date().toISOString(),
    });
  }

  private async withTaskLock<T>(
    name: string,
    fallback: T,
    fn: () => Promise<T>,
  ): Promise<T> {
    if (!isDatabaseInitialized()) return fallback;
    const acquired = await this.acquireLock(
      name,
      this.config.background.maintenance.lockTimeoutMs,
    );
    if (!acquired) {
      console.warn(
        `[vepr:auth] Maintenance task "${name}" skipped: another run holds the lock.`,
      );
      return fallback;
    }
    try {
      return await fn();
    } finally {
      await this.releaseLock(name);
    }
  }

  public async cleanupSessions(): Promise<CleanupResult> {
    if (!this.config.background.maintenance.sessionsCleanup) {
      return { skipped: true, deleted: 0 };
    }
    return await this.withTaskLock(
      "sessions-cleanup",
      { skipped: true, deleted: 0 },
      () => this.cleanupSessionsUnlocked(),
    );
  }

  private async cleanupSessionsUnlocked(): Promise<CleanupResult> {
    if (!isDatabaseInitialized()) return { skipped: true, deleted: 0 };
    const db = getKnex() as any;
    const deleted = Number(
      await db("sessions").where("expires_at", "<", iso(new Date())).del(),
    );
    return { deleted };
  }

  public async cleanupTokens(): Promise<{
    skipped?: boolean;
    verificationRequests: number;
    passwordResetSessions: number;
    oauthStates: number;
    notifications: number;
  }> {
    const empty = {
      verificationRequests: 0,
      passwordResetSessions: 0,
      oauthStates: 0,
      notifications: 0,
    };
    if (!this.config.background.maintenance.tokensCleanup) {
      return { skipped: true, ...empty };
    }
    return await this.withTaskLock<{
      skipped?: boolean;
      verificationRequests: number;
      passwordResetSessions: number;
      oauthStates: number;
      notifications: number;
    }>("tokens-cleanup", { skipped: true, ...empty }, () =>
      this.cleanupTokensUnlocked(),
    );
  }

  private async cleanupTokensUnlocked(): Promise<{
    verificationRequests: number;
    passwordResetSessions: number;
    oauthStates: number;
    notifications: number;
  }> {
    if (!isDatabaseInitialized()) {
      return {
        verificationRequests: 0,
        passwordResetSessions: 0,
        oauthStates: 0,
        notifications: 0,
      };
    }
    const db = getKnex() as any;
    const now = iso(new Date());
    const consumedCutoff = iso(new Date(Date.now() - 24 * 60 * 60_000));

    const verificationRequests = Number(
      await db("verification_requests").where("expires_at", "<", now).del(),
    );
    const passwordResetSessions = Number(
      await db("reset_sessions").where("expires_at", "<", now).del(),
    );
    const oauthStates = Number(
      await db("auth_oauth_states")
        .where("expires_at", "<", now)
        .orWhere((qb: any) => {
          qb.whereNotNull("consumed_at").andWhere(
            "consumed_at",
            "<",
            consumedCutoff,
          );
        })
        .del(),
    );

    let notifications = 0;
    const retentionDays =
      this.config.background.maintenance.notificationRetentionDays;
    if (retentionDays > 0) {
      const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60_000);
      notifications = await this.notifications.deleteOlderThan(cutoff);
    }

    return {
      verificationRequests,
      passwordResetSessions,
      oauthStates,
      notifications,
    };
  }

  public async runAll(): Promise<MaintenanceRunResult> {
    if (!isDatabaseInitialized()) return { skipped: true };
    const acquired = await this.acquireLock(
      "maintenance",
      this.config.background.maintenance.lockTimeoutMs,
    );
    if (!acquired) {
      console.warn(
        "[vepr:auth] Maintenance run skipped: another run holds the lock.",
      );
      return { skipped: true };
    }
    try {
      const outbox = await this.outbox.flushPending();
      const sessions = this.config.background.maintenance.sessionsCleanup
        ? await this.cleanupSessionsUnlocked()
        : { skipped: true, deleted: 0 };
      const tokens = this.config.background.maintenance.tokensCleanup
        ? await this.cleanupTokensUnlocked()
        : {
            skipped: true,
            verificationRequests: 0,
            passwordResetSessions: 0,
            oauthStates: 0,
            notifications: 0,
          };
      return { outbox, sessions, tokens };
    } finally {
      await this.releaseLock("maintenance");
    }
  }
}
