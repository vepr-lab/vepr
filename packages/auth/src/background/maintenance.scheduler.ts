import { getKnex, isDatabaseInitialized } from "@vepr/orm";
import type { ResolvedAuthConfig } from "../strategies/config.js";
import { AUTH_JOBS, type MaintenanceRunJobPayload } from "./contracts.js";
import type { AuthMaintenanceService } from "./maintenance.service.js";
import type { AuthOutboxService } from "./outbox.service.js";
import { withAuthTransaction } from "./transaction.js";

/**
 * Schedules recurring maintenance through delayed JobQueue jobs. A single row
 * in `auth_maintenance_state` makes slot claiming atomic across instances.
 */
export class AuthMaintenanceScheduler {
  constructor(
    private readonly maintenance: AuthMaintenanceService,
    private readonly outbox: AuthOutboxService,
    private readonly config: ResolvedAuthConfig,
  ) {}

  private get enabled(): boolean {
    return (
      this.config.background.enabled &&
      this.config.background.maintenance.enabled &&
      isDatabaseInitialized()
    );
  }

  private jobOptions(delayMs: number) {
    const job = this.config.background.jobs.maintenance;
    return {
      maxRetries: job.maxRetries,
      backoffMs: job.backoffMs,
      delayMs,
    };
  }

  public async start(): Promise<boolean> {
    if (!this.enabled) return false;
    return await this.scheduleNextSlot();
  }

  /**
   * Claims the next slot when the current schedule is due. Safe across
   * multiple application instances and repeated boots.
   */
  public async scheduleNextSlot(): Promise<boolean> {
    if (!this.enabled) return false;
    await this.maintenance.ensureStateRow("maintenance");
    const intervalMs = this.config.background.maintenance.intervalMs;

    const result = await withAuthTransaction(async () => {
      const db = getKnex() as any;
      const now = Date.now();
      const nextRunAt = now + intervalMs;
      const updated = await db("auth_maintenance_state")
        .where("name", "maintenance")
        .andWhere("next_run_at", "<=", now)
        .update({
          next_run_at: nextRunAt,
          updated_at: new Date(now).toISOString(),
        });
      if (Number(updated) !== 1) return null;

      const payload: MaintenanceRunJobPayload = { scheduledFor: nextRunAt };
      return await this.outbox.record(
        AUTH_JOBS.MAINTENANCE_RUN,
        payload as unknown as Record<string, any>,
        this.jobOptions(0),
        `maintenance:${nextRunAt}`,
      );
    });

    if (result.value) {
      await this.outbox.flushIfNotInTransaction();
      return true;
    }
    return false;
  }

  /**
   * Called by the maintenance job handler after a slot runs. Atomically
   * advances the schedule and enqueues the next delayed maintenance job.
   */
  public async completeSlot(scheduledFor: number): Promise<boolean> {
    if (!this.enabled) return false;
    await this.maintenance.ensureStateRow("maintenance");
    const intervalMs = this.config.background.maintenance.intervalMs;

    const result = await withAuthTransaction(async () => {
      const db = getKnex() as any;
      const now = Date.now();
      const nextRunAt = now + intervalMs;
      const updated = await db("auth_maintenance_state")
        .where("name", "maintenance")
        .andWhere("next_run_at", scheduledFor)
        .update({
          next_run_at: nextRunAt,
          updated_at: new Date(now).toISOString(),
        });
      if (Number(updated) !== 1) return null;

      const payload: MaintenanceRunJobPayload = { scheduledFor: nextRunAt };
      return await this.outbox.record(
        AUTH_JOBS.MAINTENANCE_RUN,
        payload as unknown as Record<string, any>,
        this.jobOptions(intervalMs),
        `maintenance:${nextRunAt}`,
      );
    });

    if (result.value) {
      await this.outbox.flushIfNotInTransaction();
      return true;
    }
    return false;
  }
}
