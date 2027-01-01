import { randomUUID } from "node:crypto";
import type { IJobQueue, JobOptions } from "@vepr/core";
import {
  getActiveTransaction,
  getKnex,
  isDatabaseInitialized,
} from "@vepr/orm";
import type { ResolvedBackgroundConfig } from "../strategies/config.js";
import type { AuthOutboxEntry } from "./contracts.js";

function isUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /unique|duplicate/i.test(message);
}

function parseJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== "string") return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapRow(row: Record<string, any>): AuthOutboxEntry {
  return {
    id: row.id,
    jobName: row.job_name,
    payload: parseJson<Record<string, any>>(row.payload, {}),
    options: parseJson<JobOptions>(row.options, {}),
    dedupeKey: row.dedupe_key ?? null,
    attempts: Number(row.attempts ?? 0),
    availableAt: Number(row.available_at ?? 0),
    claimedUntil:
      row.claimed_until === null || row.claimed_until === undefined
        ? null
        : Number(row.claimed_until),
    dispatchedAt: row.dispatched_at ? new Date(row.dispatched_at) : null,
    lastError: row.last_error ?? null,
    createdAt: row.created_at ? new Date(row.created_at) : new Date(),
  };
}

/**
 * Transactional outbox for auth background jobs.
 *
 * Rows are written through `getKnex()` and therefore share the active ORM
 * transaction (AsyncLocalStorage). Dispatch forwards rows to the @vepr/core
 * JobQueue; the outbox never executes work itself.
 */
export class AuthOutboxService {
  constructor(
    private readonly queue: IJobQueue | undefined,
    private readonly config: ResolvedBackgroundConfig,
  ) {}

  public async record(
    jobName: string,
    payload: Record<string, any>,
    options: JobOptions = {},
    dedupeKey?: string | null,
  ): Promise<string | null> {
    if (!isDatabaseInitialized()) {
      throw new Error(
        "[vepr:auth] Outbox requires an initialized database connection",
      );
    }
    const db = getKnex() as any;
    const id = randomUUID();
    const now = Date.now();
    const availableAt = now + Math.max(0, options.delayMs ?? 0);
    try {
      await db("auth_outbox").insert({
        id,
        job_name: jobName,
        payload: JSON.stringify(payload ?? {}),
        options: JSON.stringify(options ?? {}),
        dedupe_key: dedupeKey ?? null,
        attempts: 0,
        available_at: availableAt,
        claimed_until: null,
        dispatched_at: null,
        last_error: null,
        created_at: new Date(now).toISOString(),
      });
      return id;
    } catch (error) {
      if (dedupeKey && isUniqueViolation(error)) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Records a job and, when no transaction is active, tries to dispatch it
   * immediately. Dispatch failures stay in the outbox for later recovery.
   */
  public async enqueue(
    jobName: string,
    payload: Record<string, any>,
    options: JobOptions = {},
    dedupeKey?: string | null,
  ): Promise<string | null> {
    const id = await this.record(jobName, payload, options, dedupeKey);
    if (!getActiveTransaction()) {
      await this.flushPending();
    }
    return id;
  }

  public async flushIfNotInTransaction(): Promise<void> {
    if (getActiveTransaction()) return;
    await this.flushPending();
  }

  public async flushPending(): Promise<{
    dispatched: number;
    failed: number;
  }> {
    if (!isDatabaseInitialized() || !this.queue) {
      return { dispatched: 0, failed: 0 };
    }
    const db = getKnex() as any;
    const now = Date.now();
    const rows = await db("auth_outbox")
      .select("*")
      .whereNull("dispatched_at")
      .andWhere("available_at", "<=", now)
      .andWhere((qb: any) => {
        qb.whereNull("claimed_until").orWhere("claimed_until", "<", now);
      })
      .orderBy("created_at", "asc")
      .limit(this.config.outbox.batchSize);

    let dispatched = 0;
    let failed = 0;

    for (const row of rows as Array<Record<string, any>>) {
      const claimed = await this.claimRow(row.id, now);
      if (!claimed) continue;
      const entry = mapRow(row);
      try {
        await this.queue.enqueue(entry.jobName, entry.payload, entry.options);
        await db("auth_outbox").where("id", entry.id).update({
          dispatched_at: new Date().toISOString(),
          claimed_until: null,
          last_error: null,
        });
        dispatched += 1;
      } catch (error) {
        failed += 1;
        const message = error instanceof Error ? error.message : String(error);
        const attempts = entry.attempts + 1;
        const backoff = Math.min(
          this.config.outbox.maxRetryDelayMs,
          this.config.outbox.retryDelayMs * Math.max(1, attempts),
        );
        await db("auth_outbox")
          .where("id", entry.id)
          .update({
            claimed_until: null,
            available_at: Date.now() + backoff,
            last_error: message.slice(0, 2000),
          });
        console.warn(
          `[vepr:auth] Outbox dispatch failed for "${entry.jobName}" (${entry.id}): ${message}`,
        );
      }
    }

    return { dispatched, failed };
  }

  private async claimRow(id: string, now: number): Promise<boolean> {
    const db = getKnex() as any;
    const lockUntil = now + this.config.outbox.lockTimeoutMs;
    const updated = await db("auth_outbox")
      .where("id", id)
      .whereNull("dispatched_at")
      .andWhere((qb: any) => {
        qb.whereNull("claimed_until").orWhere("claimed_until", "<", now);
      })
      .update({
        claimed_until: lockUntil,
        attempts: db.raw("attempts + 1"),
      });
    return Number(updated) > 0;
  }

  public async listPending(limit = 100): Promise<AuthOutboxEntry[]> {
    if (!isDatabaseInitialized()) return [];
    const db = getKnex() as any;
    const rows = await db("auth_outbox")
      .select("*")
      .whereNull("dispatched_at")
      .orderBy("created_at", "asc")
      .limit(limit);
    return (rows as Array<Record<string, any>>).map(mapRow);
  }

  public async pendingCount(): Promise<number> {
    if (!isDatabaseInitialized()) return 0;
    const db = getKnex() as any;
    const row = await db("auth_outbox")
      .whereNull("dispatched_at")
      .count("id as count")
      .first();
    return Number(row?.count ?? 0);
  }
}
