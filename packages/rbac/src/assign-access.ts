import { DEFAULT_ROLE } from "./access-policy.js";
import type { IPermissionRepository } from "./permissions/permission.repository.js";
import type { IRoleRepository } from "./roles/role.repository.js";

export async function assignRoleToUserUseCase(
  roles: IRoleRepository,
  userId: string,
  roleId: string,
): Promise<void> {
  await roles.assignToUser(userId, roleId);
}

export async function revokeRoleFromUserUseCase(
  roles: IRoleRepository,
  userId: string,
  roleId: string,
): Promise<void> {
  await roles.revokeFromUser(userId, roleId);
}

export async function assignPermissionToUserUseCase(
  permissions: IPermissionRepository,
  userId: string,
  permissionId: string,
): Promise<void> {
  await permissions.assignToUser(userId, permissionId);
}

export async function revokePermissionFromUserUseCase(
  permissions: IPermissionRepository,
  userId: string,
  permissionId: string,
): Promise<void> {
  await permissions.revokeFromUser(userId, permissionId);
}

export async function assignDefaultRoleUseCase(
  roles: IRoleRepository,
  userId: string,
  roleName: string = DEFAULT_ROLE,
): Promise<void> {
  let role = await roles.findByName(roleName);
  if (!role) {
    role = await roles.create({
      name: roleName,
      description: "Default user role",
    });
  }
  await roles.assignToUser(userId, role.id);
}
