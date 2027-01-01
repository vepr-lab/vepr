export * from "./assignments/assignment.repository.js";
export * from "./assignments/assignment.types.js";
export * from "./audit/audit.types.js";
export * from "./authorization/authorization.types.js";
export * from "./context/index.js";
export * from "./entities.js";
export * from "./hierarchy/role-hierarchy.repository.js";
export * from "./permissions/permission.repository.js";
export * from "./permissions/permission.types.js";
export * from "./policies/policy.types.js";
export * from "./roles/role.repository.js";
export * from "./roles/role.types.js";
export * from "./subjects/subject.types.js";

export interface RbacConfig {
  autoMigrate?: boolean;
  assignDefaultRole?: boolean;
  defaultRole?: string;
  cache?: { enabled?: boolean; ttlSeconds?: number };
  policies?: { timeoutMs?: number };
  audit?: { enabled?: boolean };
}
