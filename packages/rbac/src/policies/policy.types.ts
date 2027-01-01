import type { ScopeRef } from "../context/scope.types.js";
import type { PermissionRef } from "../permissions/permission.types.js";
import type { SubjectRef } from "../subjects/subject.types.js";

export type PolicyEffect = "allow" | "deny" | "neutral";

export interface PolicyResult {
  effect: PolicyEffect;
  reason?: string;
}

export interface PolicyContext {
  subject: SubjectRef;
  permission: PermissionRef;
  tenantId?: string;
  scope?: ScopeRef;
  resource?: unknown;
  attributes?: Record<string, unknown>;
}

export interface Policy {
  readonly id: string;
  readonly priority?: number;
  evaluate(ctx: PolicyContext): Promise<PolicyResult> | PolicyResult;
}
