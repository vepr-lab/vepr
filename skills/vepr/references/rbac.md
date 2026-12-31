# Vepr RBAC Guide (`@vepr/rbac`)

`@vepr/rbac` provides role-based access control (roles, permissions, user-to-role and user-to-permission assignments, and policy evaluation). It works standalone with `@vepr/orm` and automatically integrates with `@vepr/auth` identity augmentation when `@vepr/auth` is installed.

---

## 1. Composition Root Setup

Import `@vepr/rbac` in `lib/vepr.ts` and call `.withRbac()`:

```ts
import "@vepr/auth";
import "@vepr/rbac";
import { Application } from "@vepr/core";
import { NextTransportServiceProvider } from "@vepr/core/next";
import { DatabaseServiceProvider } from "@vepr/orm";

export const app = Application.configure()
  .use(NextTransportServiceProvider)
  .use(DatabaseServiceProvider)
  .withAuth()
  .withRbac()
  .create();
```

Subpaths: `@vepr/rbac/models`, `@vepr/rbac/migrations`.

---

## 2. Managing Roles & Permissions

```ts
import {
  assignDefaultRole,
  assignPermissionToRole,
  assignPermissionToUser,
  assignRoleToUser,
  createPermission,
  createRole,
  deletePermission,
  deleteRole,
  getPermissions,
  getRolePermissions,
  getRoles,
  revokePermissionFromRole,
  revokePermissionFromUser,
  revokeRoleFromUser,
} from "@vepr/rbac";

const role = await createRole("editor", "Can publish articles");
const perm = await createPermission("articles:publish", "Publish articles");

await assignPermissionToRole(role.id, perm.id);
await assignRoleToUser(userId, role.id);
```

---

## 3. Evaluating Access in Server Actions & Pages

```ts
import { getCurrentSession } from "@vepr/auth";
import { evaluateRolesAndPermissions, getUserRbacData } from "@vepr/rbac";
import { bootstrap } from "@/lib/vepr";

export async function publishArticleAction() {
  await bootstrap();
  const { session, user } = await getCurrentSession();
  if (!session || !user) {
    return { error: "Unauthorized" };
  }

  const rbac = await getUserRbacData(user.id);
  const allowed = evaluateRolesAndPermissions(rbac, {
    roles: ["admin", "editor"],
    permissions: ["articles:publish"],
    mode: "any",
  });

  if (!allowed) {
    return { error: "Forbidden" };
  }

  return { ok: true };
}
```

When `@vepr/auth` is active, `RbacServiceProvider` registers an identity augmenter via `registerIdentityAugmenter` so `user` returned by `getCurrentSession()` is enriched with RBAC roles and permissions.

---

## 4. Rules for Agents

- Always call `await bootstrap()` before using `@vepr/rbac` facades.
- Never import `@vepr/rbac` inside `"use client"` components.
- Always enforce RBAC checks on the server (Server Actions, Route Handlers, Server Components), never solely in client UI.
