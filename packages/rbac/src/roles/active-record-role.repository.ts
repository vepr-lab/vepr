import { getKnex } from "@vepr/orm";
import type {
  AccessGrant,
  CreateRoleRecord,
  RoleRecord,
  UserAccess,
} from "../entities.js";
import { Role } from "./role.model.js";
import type { IRoleRepository } from "./role.repository.js";

/**
 * `IRoleRepository` adapter backed by the `Role` ActiveRecord model and the
 * `users_to_roles` pivot table.
 */
export class ActiveRecordRoleRepository implements IRoleRepository {
  async findAll(): Promise<RoleRecord[]> {
    const roles = await Role.query().orderBy("name", "asc").get();
    return roles.map((role) => role.toJSON() as RoleRecord);
  }

  async findById(id: string): Promise<RoleRecord | undefined> {
    const role = await Role.find(id);
    return role ? (role.toJSON() as RoleRecord) : undefined;
  }

  async findByName(name: string): Promise<RoleRecord | null> {
    const role = await Role.where("name", name).first();
    return role ? (role.toJSON() as RoleRecord) : null;
  }

  async create(record: CreateRoleRecord): Promise<RoleRecord> {
    const role = await Role.create({
      name: record.name,
      description: record.description,
    });

    return role.toJSON() as RoleRecord;
  }

  async remove(id: string): Promise<void> {
    await Role.destroy(id);
  }

  async getPermissions(roleId: string): Promise<AccessGrant[]> {
    const role = await Role.find(roleId);
    if (!role) return [];

    const permissions = await role.permissions().get();
    return permissions.map((permission) => ({
      id: permission.id as string,
      name: permission.name as string,
    }));
  }

  async loadUserAccess(userId: string): Promise<UserAccess | null> {
    const knex = getKnex();

    const roleRows = (await knex("users_to_roles")
      .join("roles", "users_to_roles.role_id", "roles.id")
      .where("users_to_roles.user_id", userId)
      .select("roles.id", "roles.name")) as AccessGrant[];

    const directPermissions = (await knex("users_to_permissions")
      .join(
        "permissions",
        "users_to_permissions.permission_id",
        "permissions.id",
      )
      .where("users_to_permissions.user_id", userId)
      .select("permissions.id", "permissions.name")) as AccessGrant[];

    if (roleRows.length === 0 && directPermissions.length === 0) {
      return { roles: [], directPermissions: [] };
    }

    const roleIds = roleRows.map((r) => r.id);
    const permissionsByRole = new Map<string, AccessGrant[]>();

    if (roleIds.length > 0) {
      const rolePermRows = (await knex("roles_to_permissions")
        .join(
          "permissions",
          "roles_to_permissions.permission_id",
          "permissions.id",
        )
        .whereIn("roles_to_permissions.role_id", roleIds)
        .select(
          "roles_to_permissions.role_id as roleId",
          "permissions.id",
          "permissions.name",
        )) as Array<AccessGrant & { roleId: string }>;

      for (const row of rolePermRows) {
        const list = permissionsByRole.get(row.roleId) ?? [];
        list.push({ id: row.id, name: row.name });
        permissionsByRole.set(row.roleId, list);
      }
    }

    return {
      roles: roleRows.map((role) => ({
        id: role.id,
        name: role.name,
        permissions: permissionsByRole.get(role.id) ?? [],
      })),
      directPermissions,
    };
  }

  async assignToUser(userId: string, roleId: string): Promise<void> {
    const knex = getKnex();
    await knex("users_to_roles")
      .insert({ user_id: userId, role_id: roleId })
      .onConflict(["user_id", "role_id"])
      .ignore();
  }

  async revokeFromUser(userId: string, roleId: string): Promise<void> {
    const knex = getKnex();
    await knex("users_to_roles")
      .where({
        user_id: userId,
        role_id: roleId,
      })
      .delete();
  }
}
