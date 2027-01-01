import type { ScopeRef } from "../context/scope.types.js";
import type { SubjectRef } from "../subjects/subject.types.js";

export type AssignmentStatus = "active" | "inactive" | "expired" | "revoked";

export interface RoleAssignment {
  id: string;
  subject: SubjectRef;
  roleId: string;
  tenantId?: string;
  scope?: ScopeRef;
  status: AssignmentStatus;
  effectiveFrom?: Date;
  expiresAt?: Date;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  createdBy?: SubjectRef;
  updatedAt?: Date;
}

export interface PermissionGrant {
  id: string;
  subject: SubjectRef;
  permission: string; // canonical name
  effect: "allow" | "deny";
  tenantId?: string;
  scope?: ScopeRef;
  expiresAt?: Date;
  status: AssignmentStatus;
  createdAt: Date;
}

export interface CreateRoleAssignmentInput {
  subject: SubjectRef;
  roleId: string;
  tenantId?: string;
  scope?: ScopeRef;
  expiresAt?: Date;
  metadata?: Record<string, unknown>;
  createdBy?: SubjectRef;
}

export interface CreatePermissionGrantInput {
  subject: SubjectRef;
  permission: string;
  effect: "allow" | "deny";
  tenantId?: string;
  scope?: ScopeRef;
  expiresAt?: Date;
}
