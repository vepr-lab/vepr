# `@vepr/rbac`

Role-Based Access Control (RBAC) and permissions management for Vepr.

## Overview

`@vepr/rbac` provides Clean Architecture role and permission management for Vepr applications. It supports role-inherited permissions, direct user-level permissions, effective permission resolution, and pure policy evaluation. When `@vepr/auth` is present in the workspace, `@vepr/rbac` automatically integrates with user creation and identity augmentation.

### Key features

- **Roles and permissions**: Create, list, inspect, and delete roles and permissions.
- **Role and user assignments**: Assign or revoke permissions on roles, assign or revoke roles on users, and assign or revoke direct permissions on users.
- **Effective permission resolution**: `resolveUserRbacData()` merges role-inherited permissions and direct user permissions into a deduplicated `effectivePermissions` list.
- **Pure access policy evaluation**: `evaluateRolesAndPermissions()` checks whether a subject satisfies required roles (any match) and required permissions (all must match).
- **Optional `@vepr/auth` integration**: Automatically assigns a configurable default role on `"system:auth:user-created"` and registers the `"vepr:rbac"` identity augmenter so `FullUser` includes `roles` and `permissions`.
- **Clean Architecture**: Pure domain policies, explicit use cases, repository ports, `RbacService`, standalone facades, and `@vepr/orm` ActiveRecord adapters.

## Installation and peer dependencies

Install `@vepr/rbac` along with its required workspace packages:

```bash
bun add @vepr/rbac @vepr/core @vepr/orm
```

### Dependencies and optional peers

| Package | Relationship | Purpose |
| --- | --- | --- |
| `@vepr/core` | Dependency (`1.0.0`) | IoC container, `ServiceProvider`, `ApplicationBuilder`, `eventBus` |
| `@vepr/orm` | Dependency (`1.0.0`) | ActiveRecord models (`Role`, `Permission`), Knex query builder, schema migrations (`runMigrations`) |
| `@vepr/auth` | Optional peer (`^1.0.0`) | Automatic default-role assignment on user creation and identity augmentation via `registerIdentityAugmenter` |

## Package exports

`@vepr/rbac` defines three entry points in `package.json`:

| Subpath | Source | Contents |
| --- | --- | --- |
| `@vepr/rbac` | `src/index.ts` | Domain types and policy functions, use cases, `RbacService`, facades, ports, `ActiveRecordRoleRepository`, `ActiveRecordPermissionRepository`, `RbacServiceProvider`, `RbacConfig`, and `withRbac` |
| `@vepr/rbac/models` | `src/models/index.ts` | ActiveRecord models (`Role`, `Permission`) and attribute interfaces |
| `@vepr/rbac/migrations` | `src/migrations/index.ts` | `rbacMigrations` array and `runRbacMigrations()` helper |

## Architecture

| Layer | Directory | Responsibility |
| --- | --- | --- |
| **Core & Access** | `src/` | Record types (`entities.ts`), policy functions (`access-policy.ts`), `RbacService` (`rbac.service.ts`), singleton context (`context.ts`), facades (`rbac.facade.ts`), and access use cases (`assign-access.ts`, `resolve-user-access.ts`) |
| **Feature Modules** | `src/roles/`, `src/permissions/` | Feature-grouped models, repository ports, ActiveRecord repositories, and management use cases |
| **Migrations & Models** | `src/migrations/`, `src/models/` | Schema migrations (`0001_create_rbac_tables`) and `./models` re-export barrel |
| **Composition and Providers** | `src/providers/`, `src/composition.ts` | `RbacServiceProvider` and `ApplicationBuilder.prototype.withRbac` augmentation |

## Configuration and provider registration

### Registering with `ApplicationBuilder`

`@vepr/rbac` augments `@vepr/core`'s `ApplicationBuilder` with `.withRbac(config?)`:

```ts
import { ApplicationBuilder } from "@vepr/core";
import "@vepr/rbac";

const app = new ApplicationBuilder().withRbac({
  autoMigrate: true,
  assignDefaultRole: true,
  defaultRole: "user",
});

await app.boot();
```

You can also register `RbacServiceProvider` directly on a container:

```ts
import { Container } from "@vepr/core";
import { RbacServiceProvider } from "@vepr/rbac";

const container = new Container();
const provider = new RbacServiceProvider(container, {
  autoMigrate: true,
  assignDefaultRole: true,
  defaultRole: "member",
});

provider.register();
await provider.boot();
```

### `RbacConfig`

```ts
export interface RbacConfig {
  /** Whether to run RBAC migrations during boot(). Defaults to true when database is initialized. */
  autoMigrate?: boolean;
  /** Whether to assign defaultRole when @vepr/auth publishes "system:auth:user-created". Defaults to true. */
  assignDefaultRole?: boolean;
  /** Default role name assigned to newly created users. Defaults to "user". */
  defaultRole?: string;
}
```

### Optional `@vepr/auth` integration

During `RbacServiceProvider.boot()`:
1. If `autoMigrate` is not `false` and `isDatabaseInitialized()` is `true`, `runRbacMigrations()` runs.
2. `RbacService` is resolved and bound via `bindRbacContext({ rbac })`.
3. If `assignDefaultRole` is not `false`, the provider subscribes to `"system:auth:user-created"` (listener ID `"vepr:rbac:default-role"`) and calls `rbac.assignDefaultRole(userId, defaultRole)`.
4. The provider dynamically imports `@vepr/auth` and, if `registerIdentityAugmenter` is present, registers the `"vepr:rbac"` identity augmenter calling `rbac.coreRbacAugmenter(user)`. If `@vepr/auth` is not installed, standalone RBAC continues without error.

## Database migrations and models

### Migrations (`@vepr/rbac/migrations`)

`0001_create_rbac_tables` creates five tables:

| Table | Columns | Notes |
| --- | --- | --- |
| `roles` | `id` (PK), `name` (unique), `description` (nullable) | Role definitions |
| `permissions` | `id` (PK), `name` (unique), `description` (nullable) | Permission definitions |
| `users_to_roles` | `user_id`, `role_id` (FK -> `roles.id`, cascade delete) | Composite primary key `["user_id", "role_id"]` |
| `users_to_permissions` | `user_id`, `permission_id` (FK -> `permissions.id`, cascade delete) | Composite primary key `["user_id", "permission_id"]` |
| `roles_to_permissions` | `role_id` (FK -> `roles.id`, cascade delete), `permission_id` (FK -> `permissions.id`, cascade delete) | Composite primary key `["role_id", "permission_id"]` |

Run migrations manually when `autoMigrate` is disabled:

```ts
import { runRbacMigrations } from "@vepr/rbac/migrations";

await runRbacMigrations();
```

### ActiveRecord models (`@vepr/rbac/models`)

- **`Role`**: Table `roles`, `timestamps = false`, `permissions()` `belongsToMany(Permission, "roles_to_permissions", "role_id", "permission_id", "id", "id")`.
- **`Permission`**: Table `permissions`, `timestamps = false`, `roles()` `belongsToMany(Role, "roles_to_permissions", "permission_id", "role_id", "id", "id")`.

## API reference

### Domain entities and access policy

- **Constant**: `DEFAULT_ROLE = "user"`.
- **Types**: `RoleRecord`, `AccessGrant`, `UserAccess`, `CreateRoleRecord`, `PermissionRecord`, `CreatePermissionRecord`, `UserRbacData`, `AugmentedRbacIdentity`.
- **Functions**:
  - `resolveUserRbacData(access: UserAccess | null): UserRbacData` - computes `{ roles, directPermissions, effectivePermissions }` by deduplicating direct and role-inherited permissions by `id`.
  - `toAugmentedRbacIdentity(access: UserAccess | null): AugmentedRbacIdentity` - projects `UserAccess` into `{ roles: string[]; permissions: string[] }`.
  - `evaluateRolesAndPermissions(subject: { roles?: string[]; permissions?: string[] }, requiredRoles?: string[], requiredPermissions?: string[]): { satisfied: boolean; reason?: string }` - requires at least one matching role when `requiredRoles` is non-empty, and all permissions when `requiredPermissions` is non-empty.

### Ports and IoC tokens

| Token | Symbol | Interface | Default adapter |
| --- | --- | --- | --- |
| `ROLE_REPOSITORY` | `Symbol.for("vepr:rbac:role-repository")` | `IRoleRepository` | `ActiveRecordRoleRepository` |
| `PERMISSION_REPOSITORY` | `Symbol.for("vepr:rbac:permission-repository")` | `IPermissionRepository` | `ActiveRecordPermissionRepository` |

### `RbacService` and facades

All `RbacService` methods (except `coreRbacAugmenter`) are also exported as standalone async facade functions from `@vepr/rbac`:

- **Roles**: `getRoles()`, `getRoleById(roleId)`, `createRole(name, description?)`, `deleteRole(roleId)`, `getRolePermissions(roleId)`.
- **Permissions**: `getPermissions()`, `getPermissionById(permissionId)`, `createPermission(name, description?)`, `deletePermission(permissionId)`.
- **Role-permission mapping**: `assignPermissionToRole(roleId, permissionId)`, `revokePermissionFromRole(roleId, permissionId)`.
- **User assignment**: `assignRoleToUser(userId, roleId)`, `revokeRoleFromUser(userId, roleId)`, `assignPermissionToUser(userId, permissionId)`, `revokePermissionFromUser(userId, permissionId)`, `assignDefaultRole(userId, roleName?)`.
- **Resolution**: `getUserRbacData(userId)`, `RbacService.coreRbacAugmenter(user)`.

### Use cases

All underlying use cases are exported directly for custom composition:
- `listRolesUseCase`, `getRoleByIdUseCase`, `createRoleUseCase`, `deleteRoleUseCase`, `getRolePermissionsUseCase`
- `listPermissionsUseCase`, `getPermissionByIdUseCase`, `createPermissionUseCase`, `deletePermissionUseCase`, `assignPermissionToRoleUseCase`, `revokePermissionFromRoleUseCase`
- `assignRoleToUserUseCase`, `revokeRoleFromUserUseCase`, `assignPermissionToUserUseCase`, `revokePermissionFromUserUseCase`, `assignDefaultRoleUseCase`
- `getUserRbacDataUseCase`, `augmentUserIdentityUseCase`

### Context helpers

- `bindRbacContext(context: RbacContext): void`
- `isRbacContextBound(): boolean`
- `rbacContext(): RbacContext` (throws if `RbacServiceProvider` has not booted)

## New authorization engine (v2)

The v2 engine adds subject-based authorization with multi-tenancy, role hierarchy, subject inheritance, direct allow/deny grants, and an extensible policy engine.

### Subjects

```ts
import { subject } from "@vepr/rbac";
const u = subject("user-1", "user");
```

### Authorization checks

```ts
import { RbacService } from "@vepr/rbac";
const allowed = await service.can(u, "posts:read", { tenantId: "t1" });
const decision = await service.explain(u, "posts:read", { tenantId: "t1" });
await service.authorize(u, "posts:read", { tenantId: "t1" }); // throws if denied
```

### Role hierarchy

```ts
await service.hierarchy.addEdge(parentRoleId, childRoleId); // child inherits parent
```

### Policies

```ts
import { registerPolicy } from "@vepr/rbac";
registerPolicy({ id: "p", priority: 10, evaluate: async (ctx) => ({ effect: "deny" }) });
```

### Cache

The engine supports an optional cache provider (wired automatically by the provider when available in the container) with versioned, tenant/scope/subject-isolated keys.

## Practical usage examples

### Creating roles, assigning permissions, and checking access

```ts
import {
  assignPermissionToRole,
  assignRoleToUser,
  createPermission,
  createRole,
  evaluateRolesAndPermissions,
  getUserRbacData,
} from "@vepr/rbac";

const adminRole = await createRole("admin", "Full system access");
const editPosts = await createPermission("posts:edit", "Edit blog posts");

await assignPermissionToRole(adminRole.id, editPosts.id);
await assignRoleToUser("user-123", adminRole.id);

const rbacData = await getUserRbacData("user-123");
const check = evaluateRolesAndPermissions(
  {
    roles: rbacData.roles.map((r) => r.name),
    permissions: rbacData.effectivePermissions.map((p) => p.name),
  },
  ["admin"],
  ["posts:edit"],
);

if (!check.satisfied) {
  throw new Error(check.reason);
}
```
