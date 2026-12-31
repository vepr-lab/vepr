/** A role as persisted (already mapped to a plain object). */
export interface RoleRecord {
  id: string;
  name: string;
  description?: string | null;
  [key: string]: any;
}

/** Minimal `{ id, name }` reference used by RBAC read models. */
export interface AccessGrant {
  id: string;
  name: string;
}

/**
 * The roles and permissions graph of a single user, as loaded from the
 * persistence layer.
 */
export interface UserAccess {
  roles: Array<AccessGrant & { permissions: AccessGrant[] }>;
  directPermissions: AccessGrant[];
}

export interface CreateRoleRecord {
  name: string;
  description?: string;
}

/** A permission as persisted (already mapped to a plain object). */
export interface PermissionRecord {
  id: string;
  name: string;
  description?: string | null;
  [key: string]: any;
}

export interface CreatePermissionRecord {
  name: string;
  description?: string;
}

export interface UserRbacData {
  roles: AccessGrant[];
  directPermissions: AccessGrant[];
  effectivePermissions: AccessGrant[];
}

export interface AugmentedRbacIdentity {
  roles: string[];
  permissions: string[];
}
