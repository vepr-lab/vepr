export interface PermissionDefinition {
  name: string;
  resource?: string;
  action?: string;
  description?: string | null;
  metadata?: Record<string, unknown>;
}

export interface PermissionRef {
  name: string;
  resource?: string;
  action?: string;
}

export type PermissionInput =
  | string
  | { resource: string; action: string; attributes?: Record<string, unknown> };

export function normalizePermission(input: PermissionInput): PermissionRef {
  if (typeof input === "string") {
    const parts = input.split(".");
    if (parts.length >= 2) {
      return {
        name: input,
        resource: parts[0],
        action: parts.slice(1).join("."),
      };
    }
    return { name: input };
  }
  const name = `${input.resource}.${input.action}`;
  return { name, resource: input.resource, action: input.action };
}

export function permissionName(input: PermissionInput): string {
  return normalizePermission(input).name;
}

export function permissionsEqual(
  a: PermissionInput,
  b: PermissionInput,
): boolean {
  return permissionName(a) === permissionName(b);
}
