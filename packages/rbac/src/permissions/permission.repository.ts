import type { CreatePermissionRecord, PermissionRecord } from "../entities.js";

/**
 * Permission persistence port.
 */
export interface IPermissionRepository {
  findAll(): Promise<PermissionRecord[]>;

  findById(id: string): Promise<PermissionRecord | undefined>;

  create(record: CreatePermissionRecord): Promise<PermissionRecord>;

  remove(id: string): Promise<void>;

  assignToRole(roleId: string, permissionId: string): Promise<void>;

  revokeFromRole(roleId: string, permissionId: string): Promise<void>;

  assignToUser(userId: string, permissionId: string): Promise<void>;

  revokeFromUser(userId: string, permissionId: string): Promise<void>;
}

/** Injection token for the permission repository port. */
export const PERMISSION_REPOSITORY = Symbol.for(
  "vepr:rbac:permission-repository",
);
