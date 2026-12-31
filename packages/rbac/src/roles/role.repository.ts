import type {
  AccessGrant,
  CreateRoleRecord,
  RoleRecord,
  UserAccess,
} from "../entities.js";

/**
 * Role persistence port.
 */
export interface IRoleRepository {
  findAll(): Promise<RoleRecord[]>;

  findById(id: string): Promise<RoleRecord | undefined>;

  findByName(name: string): Promise<RoleRecord | null>;

  create(record: CreateRoleRecord): Promise<RoleRecord>;

  remove(id: string): Promise<void>;

  /** Permissions granted to a role. */
  getPermissions(roleId: string): Promise<AccessGrant[]>;

  /**
   * Loads the full role/permission graph for a user.
   * Returns `null` when the user has no access records.
   */
  loadUserAccess(userId: string): Promise<UserAccess | null>;

  assignToUser(userId: string, roleId: string): Promise<void>;

  revokeFromUser(userId: string, roleId: string): Promise<void>;
}

/** Injection token for the role repository port. */
export const ROLE_REPOSITORY = Symbol.for("vepr:rbac:role-repository");
