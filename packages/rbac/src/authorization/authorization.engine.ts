import { randomUUID } from "node:crypto";
import type { ICacheProvider } from "@vepr/core";

import type { IAssignmentRepository } from "../assignments/assignment.repository.js";
import { buildAuthzCacheKey, getCacheRevision } from "../cache/cache-keys.js";
import type { ResolutionContext } from "../context/resolution-context.js";
import type { RoleHierarchyService } from "../hierarchy/role-hierarchy.service.js";
import type {
  PermissionInput,
  PermissionRef,
} from "../permissions/permission.types.js";
import { normalizePermission } from "../permissions/permission.types.js";
import { evaluatePolicies } from "../policies/policy.engine.js";
import type { PolicyContext } from "../policies/policy.types.js";
import { traverseSubjectRelations } from "../relationships/subject-relation.registry.js";
import type { IRoleRepository } from "../roles/role.repository.js";
import type { SubjectRef } from "../subjects/subject.types.js";
import type { AuthorizationDecision } from "./authorization.types.js";

export interface AuthorizationEngineDeps {
  roles: IRoleRepository;
  assignments: IAssignmentRepository;
  hierarchy: RoleHierarchyService;
  policyTimeoutMs?: number;
  cache?: ICacheProvider;
  cacheTtlSeconds?: number;
  cacheEnabled?: boolean;
}

export class AuthorizationEngine {
  private cache?: ICacheProvider;
  private cacheTtl: number;
  private cacheEnabled: boolean;

  constructor(private readonly deps: AuthorizationEngineDeps) {
    this.cache = deps.cache;
    this.cacheTtl = deps.cacheTtlSeconds ?? 60;
    this.cacheEnabled = deps.cacheEnabled ?? !!deps.cache;
  }

  setCache(
    cache: ICacheProvider | undefined,
    enabled = !!cache,
    ttlSeconds?: number,
  ) {
    this.cache = cache;
    this.cacheEnabled = enabled && !!cache;
    if (ttlSeconds) this.cacheTtl = ttlSeconds;
  }

  async authorize(
    subject: SubjectRef,
    permission: PermissionInput,
    ctx: ResolutionContext = {},
    options?: { useCache?: boolean },
  ): Promise<AuthorizationDecision> {
    const perm = normalizePermission(permission);
    const useCache =
      (options?.useCache ?? true) && this.cacheEnabled && !!this.cache;

    if (useCache) {
      const key = buildAuthzCacheKey({
        tenantId: ctx.tenantId,
        scopeType: ctx.scope?.type,
        scopeId: ctx.scope?.id,
        subjectType: subject.type,
        subjectId: subject.id,
        permission: perm.name,
        version: getCacheRevision(),
      });
      try {
        const cached = await this.cache?.get<AuthorizationDecision>(key);
        if (cached) return cached;
      } catch {
        // ignore cache errors
      }
    }

    const decision = await this.compute(subject, perm, ctx);

    if (useCache && this.cache) {
      const key = buildAuthzCacheKey({
        tenantId: ctx.tenantId,
        scopeType: ctx.scope?.type,
        scopeId: ctx.scope?.id,
        subjectType: subject.type,
        subjectId: subject.id,
        permission: perm.name,
        version: getCacheRevision(),
      });
      try {
        await this.cache.set(key, decision, this.cacheTtl);
      } catch {
        // ignore
      }
    }

    return decision;
  }

  private async compute(
    subject: SubjectRef,
    perm: PermissionRef,
    ctx: ResolutionContext,
  ): Promise<AuthorizationDecision> {
    const decisionId = randomUUID();
    const evaluatedAt = new Date();
    const appliedRoles: string[] = [];
    const appliedPermissions: string[] = [];
    const appliedPolicies: string[] = [];

    let subjects: SubjectRef[] = [];
    try {
      subjects = await traverseSubjectRelations(subject, ctx);
    } catch {
      subjects = [subject];
    }

    const roleIds = new Set<string>();
    for (const s of subjects) {
      const assignments =
        await this.deps.assignments.listRoleAssignmentsForSubject(s, ctx);
      for (const a of assignments) {
        if (a.status !== "active") continue;
        if (a.expiresAt && a.expiresAt <= new Date()) continue;
        if (
          a.scope &&
          ctx.scope &&
          (a.scope.type !== ctx.scope.type || a.scope.id !== ctx.scope.id)
        )
          continue;
        if (a.scope && !ctx.scope) continue;
        if (a.tenantId && ctx.tenantId && a.tenantId !== ctx.tenantId) continue;
        if (a.tenantId && !ctx.tenantId) continue;
        roleIds.add(a.roleId);
      }
    }

    const expandedRoles = await this.deps.hierarchy.expandRoles(
      Array.from(roleIds),
    );

    const allows: { kind: "role" | "grant"; id: string }[] = [];
    const denies: { kind: "grant"; id: string }[] = [];

    for (const rid of expandedRoles) {
      const perms = await this.deps.roles.getPermissions(rid);
      for (const p of perms) {
        if (p.name === perm.name) {
          allows.push({ kind: "role", id: rid });
          appliedRoles.push(rid);
          appliedPermissions.push(p.name);
        }
      }
    }

    for (const s of subjects) {
      const grants = await this.deps.assignments.listPermissionGrantsForSubject(
        s,
        ctx,
      );
      for (const g of grants) {
        if (g.permission !== perm.name) continue;
        if (g.expiresAt && g.expiresAt <= new Date()) continue;
        if (
          g.scope &&
          ctx.scope &&
          (g.scope.type !== ctx.scope.type || g.scope.id !== ctx.scope.id)
        )
          continue;
        if (g.scope && !ctx.scope) continue;
        if (g.tenantId && ctx.tenantId && g.tenantId !== ctx.tenantId) continue;
        if (g.tenantId && !ctx.tenantId) continue;
        if (g.effect === "deny") {
          denies.push({ kind: "grant", id: g.id });
        } else {
          allows.push({ kind: "grant", id: g.id });
        }
        appliedPermissions.push(g.permission);
      }
    }

    if (denies.length > 0) {
      return {
        decisionId,
        allowed: false,
        reasonCode: "DENY_EXPLICIT",
        source: denies[0],
        subject,
        permission: perm,
        tenantId: ctx.tenantId,
        scope: ctx.scope,
        appliedRoles,
        appliedPermissions,
        appliedPolicies,
        evaluatedAt,
      };
    }

    if (allows.length === 0) {
      return {
        decisionId,
        allowed: false,
        reasonCode: "DENY_NO_ALLOW",
        subject,
        permission: perm,
        tenantId: ctx.tenantId,
        scope: ctx.scope,
        appliedRoles,
        appliedPermissions,
        appliedPolicies,
        evaluatedAt,
      };
    }

    const policyCtx: PolicyContext = {
      subject,
      permission: perm,
      tenantId: ctx.tenantId,
      scope: ctx.scope,
      attributes: ctx.attributes,
    };
    const policyOutcome = await evaluatePolicies(
      policyCtx,
      this.deps.policyTimeoutMs ?? 5000,
    );
    appliedPolicies.push(...policyOutcome.applied);

    if (policyOutcome.effect === "deny") {
      return {
        decisionId,
        allowed: false,
        reasonCode: "DENY_POLICY",
        source: { kind: "grant", id: policyOutcome.applied[0] ?? "policy" },
        subject,
        permission: perm,
        tenantId: ctx.tenantId,
        scope: ctx.scope,
        appliedRoles,
        appliedPermissions,
        appliedPolicies,
        evaluatedAt,
      };
    }

    return {
      decisionId,
      allowed: true,
      reasonCode: "ALLOW",
      source: allows[0],
      subject,
      permission: perm,
      tenantId: ctx.tenantId,
      scope: ctx.scope,
      appliedRoles,
      appliedPermissions,
      appliedPolicies,
      evaluatedAt,
    };
  }

  async can(
    subject: SubjectRef,
    permission: PermissionInput,
    ctx?: ResolutionContext,
  ): Promise<boolean> {
    const d = await this.authorize(subject, permission, ctx, {
      useCache: true,
    });
    return d.allowed;
  }

  async cannot(
    subject: SubjectRef,
    permission: PermissionInput,
    ctx?: ResolutionContext,
  ): Promise<boolean> {
    return !(await this.can(subject, permission, ctx));
  }

  async explain(
    subject: SubjectRef,
    permission: PermissionInput,
    ctx?: ResolutionContext,
  ): Promise<AuthorizationDecision> {
    return this.authorize(subject, permission, ctx, { useCache: false });
  }
}
