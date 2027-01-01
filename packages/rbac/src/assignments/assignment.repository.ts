import type { ResolutionContext } from "../context/resolution-context.js";
import type { SubjectRef } from "../subjects/subject.types.js";
import type {
  CreatePermissionGrantInput,
  CreateRoleAssignmentInput,
  PermissionGrant,
  RoleAssignment,
} from "./assignment.types.js";

export interface IAssignmentRepository {
  createRoleAssignment(
    input: CreateRoleAssignmentInput,
  ): Promise<RoleAssignment>;
  findRoleAssignment(id: string): Promise<RoleAssignment | undefined>;
  listRoleAssignmentsForSubject(
    subject: SubjectRef,
    ctx?: ResolutionContext,
  ): Promise<RoleAssignment[]>;
  revokeRoleAssignment(id: string): Promise<void>;
  revokeRoleAssignmentBySubject(
    subject: SubjectRef,
    roleId: string,
    ctx?: ResolutionContext,
  ): Promise<void>;

  createPermissionGrant(
    input: CreatePermissionGrantInput,
  ): Promise<PermissionGrant>;
  listPermissionGrantsForSubject(
    subject: SubjectRef,
    ctx?: ResolutionContext,
  ): Promise<PermissionGrant[]>;
  revokePermissionGrant(id: string): Promise<void>;
}

export const ASSIGNMENT_REPOSITORY = Symbol.for(
  "vepr:rbac:assignment-repository",
);
