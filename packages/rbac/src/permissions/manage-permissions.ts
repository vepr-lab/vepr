import type { PermissionRecord } from "../entities.js";
import type { IPermissionRepository } from "./permission.repository.js";

export async function listPermissionsUseCase(
  permissions: IPermissionRepository,
): Promise<PermissionRecord[]> {
  return await permissions.findAll();
}

export async function getPermissionByIdUseCase(
  permissions: IPermissionRepository,
  permissionId: string,
): Promise<PermissionRecord | undefined> {
  return await permissions.findById(permissionId);
}

export async function createPermissionUseCase(
  permissions: IPermissionRepository,
  name: string,
  description?: string,
): Promise<PermissionRecord> {
  return await permissions.create({ name, description });
}

export async function deletePermissionUseCase(
  permissions: IPermissionRepository,
  permissionId: string,
): Promise<void> {
  await permissions.remove(permissionId);
}

export async function assignPermissionToRoleUseCase(
  permissions: IPermissionRepository,
  roleId: string,
  permissionId: string,
): Promise<void> {
  await permissions.assignToRole(roleId, permissionId);
}

export async function revokePermissionFromRoleUseCase(
  permissions: IPermissionRepository,
  roleId: string,
  permissionId: string,
): Promise<void> {
  await permissions.revokeFromRole(roleId, permissionId);
}
