export type RoleOwner = "system" | "tenant";

export interface RoleDefinition {
  id: string;
  name: string;
  description?: string | null;
  owner: RoleOwner;
  tenantId?: string;
  assignableByTenants?: boolean;
  active: boolean;
  metadata?: Record<string, unknown>;
}

export interface CreateRoleInput {
  name: string;
  description?: string;
  owner?: RoleOwner;
  tenantId?: string;
  assignableByTenants?: boolean;
  metadata?: Record<string, unknown>;
}

export interface UpdateRoleInput {
  name?: string;
  description?: string | null;
  active?: boolean;
  assignableByTenants?: boolean;
  metadata?: Record<string, unknown>;
}
