import type {
  AccessGrant,
  AugmentedRbacIdentity,
  UserAccess,
  UserRbacData,
} from "./entities.js";

export const DEFAULT_ROLE = "user";

/**
 * Pure domain calculation: resolves effective permissions from both direct
 * user permissions and role-inherited permissions.
 */
export function resolveUserRbacData(access: UserAccess | null): UserRbacData {
  if (!access) {
    return {
      roles: [],
      directPermissions: [],
      effectivePermissions: [],
    };
  }

  const roles: AccessGrant[] = access.roles.map((role) => ({
    id: role.id,
    name: role.name,
  }));

  const directPermissions = access.directPermissions;

  const effective = new Map<string, AccessGrant>();
  for (const permission of directPermissions) {
    effective.set(permission.id, permission);
  }
  for (const role of access.roles) {
    for (const permission of role.permissions) {
      effective.set(permission.id, permission);
    }
  }

  return {
    roles,
    directPermissions,
    effectivePermissions: Array.from(effective.values()),
  };
}

/**
 * Pure domain calculation: projects a user's access graph into flat role and
 * permission name lists for identity augmentation.
 */
export function toAugmentedRbacIdentity(
  access: UserAccess | null,
): AugmentedRbacIdentity {
  if (!access) {
    return { roles: [], permissions: [] };
  }

  const roles = access.roles.map((role) => role.name);
  const permissions = new Set<string>();

  for (const permission of access.directPermissions) {
    if (permission.name) {
      permissions.add(permission.name);
    }
  }

  for (const role of access.roles) {
    for (const permission of role.permissions) {
      if (permission.name) {
        permissions.add(permission.name);
      }
    }
  }

  return {
    roles,
    permissions: Array.from(permissions),
  };
}

/**
 * Pure domain rule: evaluates whether a subject satisfies required roles and permissions.
 */
export function evaluateRolesAndPermissions(
  subject: { roles?: string[]; permissions?: string[] },
  requiredRoles?: string[],
  requiredPermissions?: string[],
): { satisfied: boolean; reason?: string } {
  const userRoles = Array.isArray(subject.roles) ? subject.roles : [];
  const userPermissions = Array.isArray(subject.permissions)
    ? subject.permissions
    : [];

  if (requiredRoles && requiredRoles.length > 0) {
    const hasRole = requiredRoles.some((role) => userRoles.includes(role));
    if (!hasRole) {
      return {
        satisfied: false,
        reason: `User lacks required roles: ${requiredRoles.join(", ")}`,
      };
    }
  }

  if (requiredPermissions && requiredPermissions.length > 0) {
    const hasAllPermissions = requiredPermissions.every((perm) =>
      userPermissions.includes(perm),
    );
    if (!hasAllPermissions) {
      return {
        satisfied: false,
        reason: `User lacks required permissions: ${requiredPermissions.join(", ")}`,
      };
    }
  }

  return { satisfied: true };
}
