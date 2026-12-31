export * from "./entities.js";
export * from "./permissions/permission.repository.js";
export * from "./roles/role.repository.js";

/**
 * Configuration options for {@link RbacServiceProvider}.
 */
export interface RbacConfig {
  /**
   * Whether to automatically run RBAC database migrations during RbacServiceProvider.boot().
   * Defaults to `true` when database connection is initialized.
   */
  autoMigrate?: boolean;

  /**
   * Whether to automatically assign a default role when a new user is created
   * via `@vepr/auth` (`system:auth:user-created` event).
   * Defaults to `true`.
   */
  assignDefaultRole?: boolean;

  /**
   * Name of the default role assigned to newly created users.
   * Defaults to `"user"`.
   */
  defaultRole?: string;
}
