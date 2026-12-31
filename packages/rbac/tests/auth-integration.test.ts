import { AuthService, AuthServiceProvider } from "@vepr/auth";
import { Application, container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assignPermissionToRole,
  assignRoleToUser,
  createPermission,
  createRole,
  evaluateRolesAndPermissions,
  RbacServiceProvider,
} from "../src/index.js";

describe("@vepr/auth + @vepr/rbac integration", () => {
  let db: any;

  beforeAll(async () => {
    db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });

    container.clear();
    new KernelServiceProvider(container).register();

    const authProvider = new AuthServiceProvider(container);
    const rbacProvider = new RbacServiceProvider(container);

    authProvider.register();
    rbacProvider.register();

    await authProvider.boot();
    await rbacProvider.boot();
  });

  afterAll(async () => {
    if (db) {
      await db.destroy();
    }
  });

  it("supports Application.configure().withAuth().withRbac()", () => {
    const app = Application.configure().withAuth().withRbac().create();
    expect(app.providers()).toHaveLength(2);
  });

  it("assigns default role on signUp and augments user roles & permissions", async () => {
    const authService = await container.resolve(AuthService);

    const signUpResult = await authService.signUp({
      email: "rbac-user@vepr.eu",
      username: "rbacuser",
      password: "secretpassword123",
      terms: true,
    });

    expect(signUpResult.status).toBe("SUCCESS");
    if (signUpResult.status !== "SUCCESS") {
      throw new Error("Expected SUCCESS");
    }

    // Default role 'user' should have been assigned via system:auth:user-created
    const signInResult = await authService.signIn({
      email: "rbac-user@vepr.eu",
      password: "secretpassword123",
    });

    expect(signInResult.status).toBe("SUCCESS");
    if (signInResult.status !== "SUCCESS") {
      throw new Error("Expected SUCCESS");
    }

    expect(signInResult.user.roles).toEqual(["user"]);
    expect(signInResult.user.permissions).toEqual([]);

    // Assign an admin role + permission and verify checkSecurity
    const adminRole = await createRole("admin", "Admin");
    const writePerm = await createPermission("posts:write", "Write posts");
    await assignPermissionToRole(adminRole.id, writePerm.id);
    await assignRoleToUser(signInResult.user.id, adminRole.id);

    const refreshedSignIn = await authService.signIn({
      email: "rbac-user@vepr.eu",
      password: "secretpassword123",
    });

    expect(refreshedSignIn.status).toBe("SUCCESS");
    if (refreshedSignIn.status !== "SUCCESS") {
      throw new Error("Expected SUCCESS");
    }

    expect(refreshedSignIn.user.roles).toContain("user");
    expect(refreshedSignIn.user.roles).toContain("admin");
    expect(refreshedSignIn.user.permissions).toContain("posts:write");

    const allowed = evaluateRolesAndPermissions(
      refreshedSignIn.user,
      ["admin"],
      ["posts:write"],
    );
    expect(allowed.satisfied).toBe(true);

    const denied = evaluateRolesAndPermissions(refreshedSignIn.user, [
      "superadmin",
    ]);
    expect(denied.satisfied).toBe(false);
  });
});
