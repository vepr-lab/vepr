import { Inject, Injectable } from "@vepr/core";
import {
  assignDefaultRoleUseCase,
  assignPermissionToUserUseCase,
  assignRoleToUserUseCase,
  revokePermissionFromUserUseCase,
  revokeRoleFromUserUseCase,
} from "./assign-access.js";
import type {
  AccessGrant,
  AugmentedRbacIdentity,
  PermissionRecord,
  RoleRecord,
  UserRbacData,
} from "./entities.js";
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

/**
 * Application service coordinating RBAC use cases.
 */
@Injectable()
export class RbacService {
  constructor(
    @Inject(ROLE_REPOSITORY) private readonly roles: IRoleRepository,
    @Inject(PERMISSION_REPOSITORY)
    private readonly permissions: IPermissionRepository,
  ) {}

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

  /**
   * Ensures the default role exists and assigns it to the given user.
   */
  async assignDefaultRole(userId: string, roleName?: string): Promise<void> {
    return assignDefaultRoleUseCase(this.roles, userId, roleName);
  }

  async getUserRbacData(userId: string): Promise<UserRbacData> {
    return getUserRbacDataUseCase(this.roles, userId);
  }

  /**
   * Identity augmenter compatible with `@vepr/auth`'s `registerIdentityAugmenter`.
   */
  async coreRbacAugmenter(user: {
    id?: string;
  }): Promise<AugmentedRbacIdentity> {
    return augmentUserIdentityUseCase(this.roles, user);
  }
}
