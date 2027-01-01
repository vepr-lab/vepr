import { randomUUID } from "node:crypto";
import { getKnex, isDatabaseInitialized } from "@vepr/orm";
import type { ISecretCipher } from "../crypto/contracts.js";
import type { AuthNotificationKind, QueuedAuthNotification } from "./types.js";

export interface AuthNotificationRecord {
  id: string;
  kind: AuthNotificationKind;
  recipient: string;
  status: string;
  dedupeKey: string | null;
  attempts: number;
  processingStartedAt: number | null;
  sentAt: Date | null;
  lastError: string | null;
  createdAt: Date;
}

export type NotificationClaimResult =
  | { status: "claimed"; notification: QueuedAuthNotification }
  | { status: "already_sent" }
  | { status: "busy" }
  | { status: "missing" }
  | { status: "corrupt" };

function isUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /unique|duplicate/i.test(message);
}

function mapRecord(row: Record<string, any>): AuthNotificationRecord {
  return {
    id: row.id,
    kind: row.kind,
    recipient: row.recipient,
    status: row.status,
    dedupeKey: row.dedupe_key ?? null,
    attempts: Number(row.attempts ?? 0),
    processingStartedAt:
      row.processing_started_at === null ||
      row.processing_started_at === undefined
        ? null
        : Number(row.processing_started_at),
    sentAt: row.sent_at ? new Date(row.sent_at) : null,
    lastError: row.last_error ?? null,
    createdAt: row.created_at ? new Date(row.created_at) : new Date(),
  };
}

/**
 * Persistent notification store. Secret payload data (verification codes,
 * reset codes) is encrypted with SECRET_CIPHER before it is written to the
 * database, so JobQueue payloads only need a notification id.
 */
export class AuthNotificationStore {
  constructor(
    private readonly cipher: ISecretCipher,
    private readonly locale = "en",
  ) {}

  public async create(
    kind: AuthNotificationKind,
    input: {
      recipient: string;
      data: Record<string, any>;
      dedupeKey?: string | null;
      locale?: string;
    },
  ): Promise<AuthNotificationRecord | null> {
    if (!isDatabaseInitialized()) {
      throw new Error(
        "[vepr:auth] Notification store requires an initialized database connection",
      );
    }
    const db = getKnex() as any;
    const id = randomUUID();
    const now = new Date();
    const encrypted = Buffer.from(
      this.cipher.encrypt(
        JSON.stringify({
          data: input.data ?? {},
          locale: input.locale ?? this.locale,
        }),
      ),
    ).toString("base64");

    try {
      await db("auth_notifications").insert({
        id,
        kind,
        recipient: input.recipient,
        payload_encrypted: encrypted,
        status: "pending",
        dedupe_key: input.dedupeKey ?? null,
        attempts: 0,
        processing_started_at: null,
        sent_at: null,
        last_error: null,
        created_at: now.toISOString(),
      });
    } catch (error) {
      if (input.dedupeKey && isUniqueViolation(error)) {
        return null;
      }
      throw error;
    }

    return {
      id,
      kind,
      recipient: input.recipient,
      status: "pending",
      dedupeKey: input.dedupeKey ?? null,
      attempts: 0,
      processingStartedAt: null,
      sentAt: null,
      lastError: null,
      createdAt: now,
    };
  }

  public async findById(id: string): Promise<AuthNotificationRecord | null> {
    if (!isDatabaseInitialized()) return null;
    const db = getKnex() as any;
    const row = await db("auth_notifications").where("id", id).first();
    return row ? mapRecord(row) : null;
  }

  /**
   * Atomically claims a notification for delivery. Already sent notifications
   * are skipped (idempotency), stale processing claims can be recovered.
   */
  public async claimForDelivery(
    id: string,
    lockTimeoutMs = 300_000,
  ): Promise<NotificationClaimResult> {
    if (!isDatabaseInitialized()) return { status: "missing" };
    const db = getKnex() as any;
    const existing = await db("auth_notifications").where("id", id).first();
    if (!existing) return { status: "missing" };
    if (existing.status === "sent") return { status: "already_sent" };

    const now = Date.now();
    const staleBefore = now - lockTimeoutMs;
    const updated = await db("auth_notifications")
      .where("id", id)
      .whereIn("status", ["pending", "processing"])
      .andWhere((qb: any) => {
        qb.where("status", "pending").orWhere(
          "processing_started_at",
          "<=",
          staleBefore,
        );
      })
      .update({
        status: "processing",
        processing_started_at: now,
        attempts: db.raw("attempts + 1"),
      });

    if (Number(updated) === 0) {
      return { status: "busy" };
    }

    const row = await db("auth_notifications").where("id", id).first();
    if (!row) return { status: "missing" };

    try {
      const raw = Buffer.from(String(row.payload_encrypted), "base64");
      const decoded = JSON.parse(this.cipher.decryptToString(raw)) as {
        data: Record<string, any>;
        locale?: string;
      };
      return {
        status: "claimed",
        notification: {
          id: row.id,
          kind: row.kind,
          recipient: row.recipient,
          data: decoded.data ?? {},
          locale: decoded.locale ?? this.locale,
          createdAt: new Date(row.created_at),
        },
      };
    } catch {
      await this.markSkipped(id, "Failed to decrypt notification payload");
      return { status: "corrupt" };
    }
  }

  public async markSent(id: string): Promise<void> {
    if (!isDatabaseInitialized()) return;
    const db = getKnex() as any;
    await db("auth_notifications").where("id", id).update({
      status: "sent",
      sent_at: new Date().toISOString(),
      processing_started_at: null,
      last_error: null,
    });
  }

  public async markRetry(id: string, error: string): Promise<void> {
    if (!isDatabaseInitialized()) return;
    const db = getKnex() as any;
    await db("auth_notifications")
      .where("id", id)
      .update({
        status: "pending",
        processing_started_at: null,
        last_error: error.slice(0, 2000),
      });
  }

  public async markSkipped(id: string, error: string): Promise<void> {
    if (!isDatabaseInitialized()) return;
    const db = getKnex() as any;
    await db("auth_notifications")
      .where("id", id)
      .update({
        status: "skipped",
        processing_started_at: null,
        last_error: error.slice(0, 2000),
      });
  }

  public async deleteOlderThan(cutoff: Date): Promise<number> {
    if (!isDatabaseInitialized()) return 0;
    const db = getKnex() as any;
    return Number(
      await db("auth_notifications")
        .whereIn("status", ["sent", "skipped", "failed"])
        .andWhere("created_at", "<", cutoff.toISOString())
        .del(),
    );
  }
}
