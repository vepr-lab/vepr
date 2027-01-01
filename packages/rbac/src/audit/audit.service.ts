import { randomUUID } from "node:crypto";
import { getKnex } from "@vepr/orm";
import type { AuditEntry } from "./audit.types.js";

export class AuditService {
  async record(entry: Omit<AuditEntry, "id" | "createdAt">): Promise<void> {
    const knex = getKnex();
    const hasTable = await knex.schema.hasTable("rbac_audit");
    if (!hasTable) return;
    await knex("rbac_audit").insert({
      id: randomUUID(),
      actor_type: entry.actorType ?? null,
      actor_id: entry.actorId ?? null,
      action: entry.action,
      target_type: entry.targetType ?? null,
      target_id: entry.targetId ?? null,
      tenant_id: entry.tenantId ?? null,
      scope_type: entry.scopeType ?? null,
      scope_id: entry.scopeId ?? null,
      correlation_id: entry.correlationId ?? null,
      payload: entry.payload ? JSON.stringify(entry.payload) : null,
      created_at: new Date().toISOString(),
    });
  }
}
