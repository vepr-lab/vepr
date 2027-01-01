import { Inject, Injectable } from "@vepr/core";
import {
  assignDefaultRoleUseCase,
  assignPermissionToUserUseCase,
  assignRoleToUserUseCase,
  revokePermissionFromUserUseCase,
  revokeRoleFromUserUseCase,
} from "./assign-access.js";
import {
  ASSIGNMENT_REPOSITORY,
  type IAssignmentRepository,
} from "./assignments/assignment.repository.js";
import { AuthorizationEngine } from "./authorization/authorization.engine.js";
import type { AuthorizationDecision } from "./authorization/authorization.types.js";
import type { ResolutionContext } from "./context/resolution-context.js";
import type {
  AccessGrant,
  AugmentedRbacIdentity,
  PermissionRecord,
  RoleRecord,
  UserRbacData,
} from "./entities.js";
import {
  type IRoleHierarchyRepository,
  ROLE_HIERARCHY_REPOSITORY,
} from "./hierarchy/role-hierarchy.repository.js";
import { RoleHierarchyService } from "./hierarchy/role-hierarchy.service.js";
import {
  assignPermissionToRoleUseCase,
  createPermissionUseCase,
  deletePermissionUseCase,
  getPermissionByIdUseCase,
  listPermissionsUseCase,
  revokePermissionFromRoleUseCase,
} from "./permissions/manage-permissions.js";
import {
  type IPermissionRepository,
  PERMISSION_REPOSITORY,
} from "./permissions/permission.repository.js";
import type { PermissionInput } from "./permissions/permission.types.js";
import {
  augmentUserIdentityUseCase,
  getUserRbacDataUseCase,
} from "./resolve-user-access.js";
import {
  createRoleUseCase,
  deleteRoleUseCase,
  getRoleByIdUseCase,
  getRolePermissionsUseCase,
  listRolesUseCase,
} from "./roles/manage-roles.js";
import {
  type IRoleRepository,
  ROLE_REPOSITORY,
} from "./roles/role.repository.js";
import type { SubjectRef } from "./subjects/subject.types.js";

@Injectable()
export class RbacService {
  private hierarchyService: RoleHierarchyService;
  private engine: AuthorizationEngine;

  constructor(
    @Inject(ROLE_REPOSITORY) private readonly roles: IRoleRepository,
    @Inject(PERMISSION_REPOSITORY)
    private readonly permissions: IPermissionRepository,
    @Inject(ASSIGNMENT_REPOSITORY)
    private readonly assignments: IAssignmentRepository,
    @Inject(ROLE_HIERARCHY_REPOSITORY)
    private readonly hierarchyRepo: IRoleHierarchyRepository,
  ) {
    this.hierarchyService = new RoleHierarchyService(this.hierarchyRepo);
    this.engine = new AuthorizationEngine({
      roles: this.roles,
      assignments: this.assignments,
      hierarchy: this.hierarchyService,
    });
  }

  // ... keep existing methods
  async getRoles(): Promise<RoleRecord[]> {
    return listRolesUseCase(this.roles);
  }
  async getRoleById(roleId: string): Promise<RoleRecord | undefined> {
    return getRoleByIdUseCase(this.roles, roleId);
  }
  async createRole(name: string, description?: string): Promise<RoleRecord> {
    return createRoleUseCase(this.roles, name, description);
  }
  async deleteRole(roleId: string): Promise<void> {
    return deleteRoleUseCase(this.roles, roleId);
  }
  async getPermissions(): Promise<PermissionRecord[]> {
    return listPermissionsUseCase(this.permissions);
  }
  async getPermissionById(
    permissionId: string,
  ): Promise<PermissionRecord | undefined> {
    return getPermissionByIdUseCase(this.permissions, permissionId);
  }
  async createPermission(
    name: string,
    description?: string,
  ): Promise<PermissionRecord> {
    return createPermissionUseCase(this.permissions, name, description);
  }
  async deletePermission(permissionId: string): Promise<void> {
    return deletePermissionUseCase(this.permissions, permissionId);
  }
  async getRolePermissions(roleId: string): Promise<AccessGrant[]> {
    return getRolePermissionsUseCase(this.roles, roleId);
  }
  async assignPermissionToRole(
    roleId: string,
    permissionId: string,
  ): Promise<void> {
    return assignPermissionToRoleUseCase(
      this.permissions,
      roleId,
      permissionId,
    );
  }
  async revokePermissionFromRole(
    roleId: string,
    permissionId: string,
  ): Promise<void> {
    return revokePermissionFromRoleUseCase(
      this.permissions,
      roleId,
      permissionId,
    );
  }
  async assignRoleToUser(userId: string, roleId: string): Promise<void> {
    return assignRoleToUserUseCase(this.roles, userId, roleId);
  }
  async revokeRoleFromUser(userId: string, roleId: string): Promise<void> {
    return revokeRoleFromUserUseCase(this.roles, userId, roleId);
  }
  async assignPermissionToUser(
    userId: string,
    permissionId: string,
  ): Promise<void> {
    return assignPermissionToUserUseCase(
      this.permissions,
      userId,
      permissionId,
    );
  }
  async revokePermissionFromUser(
    userId: string,
    permissionId: string,
  ): Promise<void> {
    return revokePermissionFromUserUseCase(
      this.permissions,
      userId,
      permissionId,
    );
  }
  async assignDefaultRole(userId: string, roleName?: string): Promise<void> {
    return assignDefaultRoleUseCase(this.roles, userId, roleName);
  }
  async getUserRbacData(userId: string): Promise<UserRbacData> {
    return getUserRbacDataUseCase(this.roles, userId);
  }
  async coreRbacAugmenter(user: {
    id?: string;
  }): Promise<AugmentedRbacIdentity> {
    return augmentUserIdentityUseCase(this.roles, user);
  }

  setCacheProvider(cache: any, enabled = true, ttlSeconds?: number): void {
    this.engine.setCache(cache, enabled, ttlSeconds);
  }

  // New authorization API
  async can(
    subject: SubjectRef,
    permission: PermissionInput,
    ctx?: ResolutionContext,
  ): Promise<boolean> {
    return this.engine.can(subject, permission, ctx);
  }
  async cannot(
    subject: SubjectRef,
    permission: PermissionInput,
    ctx?: ResolutionContext,
  ): Promise<boolean> {
    return this.engine.cannot(subject, permission, ctx);
  }
  async authorize(
    subject: SubjectRef,
    permission: PermissionInput,
    ctx?: ResolutionContext,
  ): Promise<AuthorizationDecision> {
    return this.engine.authorize(subject, permission, ctx);
  }
  async explain(
    subject: SubjectRef,
    permission: PermissionInput,
    ctx?: ResolutionContext,
  ): Promise<AuthorizationDecision> {
    return this.engine.explain(subject, permission, ctx);
  }

  // New services access
  get hierarchy(): RoleHierarchyService {
    return this.hierarchyService;
  }
  get assignmentsRepo(): IAssignmentRepository {
    return this.assignments;
  }
  get engineInstance(): AuthorizationEngine {
    return this.engine;
  }
}
