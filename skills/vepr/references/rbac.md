# Vepr RBAC Guide (`@vepr/rbac`)

`@vepr/rbac` provides subject-based authorization: roles, permissions, assignments (direct allow/deny grants), role hierarchy, subject inheritance, multi-tenancy/scope, and an extensible policy engine. It works standalone with `@vepr/orm` and integrates with `@vepr/auth` for identity augmentation and default role assignment.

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
  .withRbac({ defaultRole: "user" })
  .create();
```

Subpaths: `@vepr/rbac/models`, `@vepr/rbac/migrations`.

---

## 2. Subjects and authorization checks

```ts
import { subject } from "@vepr/rbac";

const u = subject("user-1", "user");

const allowed = await rbac.can(u, "posts:read", { tenantId: "t1" });
const decision = await rbac.explain(u, "posts:read", { tenantId: "t1" });
await rbac.authorize(u, "posts:read", { tenantId: "t1" }); // throws if denied
```

`decision` includes `allowed`, `reasonCode`, `matchedRule`, `evaluatedPolicies`.

---

## 3. Managing roles & permissions

```ts
import { createRole, createPermission, assignPermissionToRole, assignRoleToUser } from "@vepr/rbac";

const role = await createRole("editor", "Can publish articles");
const perm = await createPermission("articles:publish", "Publish articles");
await assignPermissionToRole(role.id, perm.id);
await assignRoleToUser("user-1", role.id);
```

---

## 4. Role hierarchy and subject inheritance

```ts
await rbac.hierarchy.addEdge(parentRoleId, childRoleId); // child inherits parent permissions
```

Register a subject relation provider to resolve parent subjects (e.g. user -> team):

```ts
import { registerSubjectRelationProvider, subject } from "@vepr/rbac";
registerSubjectRelationProvider({
  id: "team-to-user",
  getParents: async (s) => (s.type === "user" ? [subject("team1", "team")] : []),
});
```

---

## 5. Policies

```ts
import { registerPolicy } from "@vepr/rbac";
registerPolicy({
  id: "deny-writes",
  priority: 10,
  evaluate: async (ctx) => ({ effect: "deny", reason: "blocked" }),
});
```

Policies are evaluated by priority; a deny short-circuits.

---

## 6. Rules for agents

- Always call `await bootstrap()` before using `@vepr/rbac` facades.
- Never import `@vepr/rbac` inside `"use client"` components.
- Always enforce RBAC checks on the server (Server Actions, Route Handlers, Server Components).
- Use `subject(id, type)` for all authorization calls.