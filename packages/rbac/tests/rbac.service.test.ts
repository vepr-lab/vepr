import { Container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assignPermissionToRole,
  assignPermissionToUser,
  assignRoleToUser,
  createPermission,
  createRole,
  getUserRbacData,
  RbacService,
  RbacServiceProvider,
} from "../src/index.js";

describe("RbacService (Standalone without @vepr/auth)", () => {
  let db: any;
  let container: Container;
  let rbacService: RbacService;

  beforeAll(async () => {
    db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });

    container = new Container();
    new KernelServiceProvider(container).register();

    const provider = new RbacServiceProvider(container);
    provider.register();
    await provider.boot();

    rbacService = await container.resolve(RbacService);
  });

  afterAll(async () => {
    if (db) {
      await db.destroy();
    }
  });

  it("createRole and createPermission return single records, not arrays", async () => {
    const role = await createRole("editor", "Editor role");
    expect(role).toBeDefined();
    expect(Array.isArray(role)).toBe(false);
    expect(role.name).toBe("editor");

    const perm = await createPermission("articles:publish", "Publish articles");
    expect(perm).toBeDefined();
    expect(Array.isArray(perm)).toBe(false);
    expect(perm.name).toBe("articles:publish");
  });

  it("computes effective permissions from roles and direct user assignments for arbitrary subject IDs", async () => {
    const role = await createRole("moderator", "Moderator");
    const rolePerm = await createPermission("posts:delete", "Delete posts");
    const directPerm = await createPermission("reports:view", "View reports");

    await assignPermissionToRole(role.id, rolePerm.id);
    await assignRoleToUser("external-user-42", role.id);
    await assignPermissionToUser("external-user-42", directPerm.id);

    const data = await getUserRbacData("external-user-42");
    expect(data.roles.map((r) => r.name)).toEqual(["moderator"]);
    expect(data.directPermissions.map((p) => p.name)).toEqual(["reports:view"]);
    expect(data.effectivePermissions.map((p) => p.name).sort()).toEqual([
      "posts:delete",
      "reports:view",
    ]);

    const augmented = await rbacService.coreRbacAugmenter({
      id: "external-user-42",
    });
    expect(augmented.roles).toEqual(["moderator"]);
    expect(augmented.permissions.sort()).toEqual([
      "posts:delete",
      "reports:view",
    ]);
  });

  it("assignDefaultRole creates the default role if missing and assigns it", async () => {
    await rbacService.assignDefaultRole("subject-1");
    const data = await getUserRbacData("subject-1");
    expect(data.roles.map((r) => r.name)).toEqual(["user"]);
  });
});
