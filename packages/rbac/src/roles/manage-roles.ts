import type { AccessGrant, RoleRecord } from "../entities.js";
import type { IRoleRepository } from "./role.repository.js";

export async function listRolesUseCase(
  roles: IRoleRepository,
): Promise<RoleRecord[]> {
  return await roles.findAll();
}

export async function getRoleByIdUseCase(
  roles: IRoleRepository,
  roleId: string,
): Promise<RoleRecord | undefined> {
  return await roles.findById(roleId);
}

export async function createRoleUseCase(
  roles: IRoleRepository,
  name: string,
  description?: string,
): Promise<RoleRecord> {
  return await roles.create({ name, description });
}

export async function deleteRoleUseCase(
  roles: IRoleRepository,
  roleId: string,
): Promise<void> {
  await roles.remove(roleId);
}

export async function getRolePermissionsUseCase(
  roles: IRoleRepository,
  roleId: string,
): Promise<AccessGrant[]> {
  return await roles.getPermissions(roleId);
}
