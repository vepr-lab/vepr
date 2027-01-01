import type { ResolutionContext } from "../context/resolution-context.js";
import type { PermissionRef } from "../permissions/permission.types.js";
import type { SubjectRef } from "../subjects/subject.types.js";

export interface AuthorizationDecision {
  decisionId: string;
  allowed: boolean;
  reasonCode: string;
  source?: { kind: "role" | "grant" | "policy"; id: string };
  subject: SubjectRef;
  permission: PermissionRef;
  tenantId?: string;
  scope?: ResolutionContext["scope"];
  appliedRoles: string[];
  appliedPermissions: string[];
  appliedPolicies: string[];
  diagnostics?: Record<string, unknown>;
  evaluatedAt: Date;
}
