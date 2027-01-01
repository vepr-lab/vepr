import { randomUUID } from "node:crypto";
import { getKnex } from "@vepr/orm";
import type { ResolutionContext } from "../context/resolution-context.js";
import type { SubjectRef } from "../subjects/subject.types.js";
import type { IAssignmentRepository } from "./assignment.repository.js";
import type {
  CreatePermissionGrantInput,
  CreateRoleAssignmentInput,
  PermissionGrant,
  RoleAssignment,
} from "./assignment.types.js";

function rowToRoleAssignment(row: any): RoleAssignment {
  return {
    id: row.id,
    subject: { id: row.subject_id, type: row.subject_type },
    roleId: row.role_id,
    tenantId: row.tenant_id ?? undefined,
    scope: row.scope_type
      ? { type: row.scope_type, id: row.scope_id }
      : undefined,
    status: row.status,
    effectiveFrom: row.effective_from
      ? new Date(row.effective_from)
      : undefined,
    expiresAt: row.expires_at ? new Date(row.expires_at) : undefined,
    metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
    createdAt: new Date(row.created_at),
    createdBy: row.created_by_id
      ? { id: row.created_by_id, type: row.created_by_type }
      : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at) : undefined,
  };
}

function rowToPermissionGrant(row: any): PermissionGrant {
  return {
    id: row.id,
    subject: { id: row.subject_id, type: row.subject_type },
    permission: row.permission,
    effect: row.effect,
    tenantId: row.tenant_id ?? undefined,
    scope: row.scope_type
      ? { type: row.scope_type, id: row.scope_id }
      : undefined,
    status: row.status,
    expiresAt: row.expires_at ? new Date(row.expires_at) : undefined,
    createdAt: new Date(row.created_at),
  };
}

export class ActiveRecordAssignmentRepository implements IAssignmentRepository {
  async createRoleAssignment(
    input: CreateRoleAssignmentInput,
  ): Promise<RoleAssignment> {
    const knex = getKnex();
    const id = randomUUID();
    const now = new Date().toISOString();
    await knex("role_assignments").insert({
      id,
      subject_type: input.subject.type,
      subject_id: input.subject.id,
      role_id: input.roleId,
      tenant_id: input.tenantId ?? null,
      scope_type: input.scope?.type ?? null,
      scope_id: input.scope?.id ?? null,
      status: "active",
      expires_at: input.expiresAt ? input.expiresAt.toISOString() : null,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      created_at: now,
      created_by_type: input.createdBy?.type ?? null,
      created_by_id: input.createdBy?.id ?? null,
    });
    const row = await knex("role_assignments").where({ id }).first();
    return rowToRoleAssignment(row);
  }

  async findRoleAssignment(id: string): Promise<RoleAssignment | undefined> {
    const knex = getKnex();
    const row = await knex("role_assignments").where({ id }).first();
    return row ? rowToRoleAssignment(row) : undefined;
  }

  async listRoleAssignmentsForSubject(
    subject: SubjectRef,
    ctx?: ResolutionContext,
  ): Promise<RoleAssignment[]> {
    const knex = getKnex();
    let q = knex("role_assignments").where({
      subject_type: subject.type,
      subject_id: subject.id,
      status: "active",
    });
    if (ctx?.tenantId) q = q.andWhere("tenant_id", ctx.tenantId);
    const rows = await q;
    return rows
      .map(rowToRoleAssignment)
      .filter((a) => !a.expiresAt || a.expiresAt > new Date());
  }

  async revokeRoleAssignment(id: string): Promise<void> {
    const knex = getKnex();
    await knex("role_assignments")
      .where({ id })
      .update({ status: "revoked", updated_at: new Date().toISOString() });
  }

  async revokeRoleAssignmentBySubject(
    subject: SubjectRef,
    roleId: string,
    ctx?: ResolutionContext,
  ): Promise<void> {
    const knex = getKnex();
    let q = knex("role_assignments").where({
      subject_type: subject.type,
      subject_id: subject.id,
      role_id: roleId,
    });
    if (ctx?.tenantId) q = q.andWhere("tenant_id", ctx.tenantId);
    await q.update({ status: "revoked", updated_at: new Date().toISOString() });
  }

  async createPermissionGrant(
    input: CreatePermissionGrantInput,
  ): Promise<PermissionGrant> {
    const knex = getKnex();
    const id = randomUUID();
    const now = new Date().toISOString();
    await knex("permission_grants").insert({
      id,
      subject_type: input.subject.type,
      subject_id: input.subject.id,
      permission: input.permission,
      effect: input.effect,
      tenant_id: input.tenantId ?? null,
      scope_type: input.scope?.type ?? null,
      scope_id: input.scope?.id ?? null,
      status: "active",
      expires_at: input.expiresAt ? input.expiresAt.toISOString() : null,
      created_at: now,
    });
    const row = await knex("permission_grants").where({ id }).first();
    return rowToPermissionGrant(row);
  }

  async listPermissionGrantsForSubject(
    subject: SubjectRef,
    ctx?: ResolutionContext,
  ): Promise<PermissionGrant[]> {
    const knex = getKnex();
    let q = knex("permission_grants").where({
      subject_type: subject.type,
      subject_id: subject.id,
      status: "active",
    });
    if (ctx?.tenantId) q = q.andWhere("tenant_id", ctx.tenantId);
    const rows = await q;
    return rows
      .map(rowToPermissionGrant)
      .filter((g) => !g.expiresAt || g.expiresAt > new Date());
  }

  async revokePermissionGrant(id: string): Promise<void> {
    const knex = getKnex();
    await knex("permission_grants").where({ id }).update({ status: "revoked" });
  }
}
