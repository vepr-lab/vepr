import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.ENCRYPTION_KEY = "MDEyMzQ1Njc4OWFiY2RlZg==";
});

import { Application, container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { checkSecurity, getAuthRoutes } from "../src/extensibility/index.js";
import "../src/composition.js";
import { isSystemInstalled } from "../src/index.js";
import { AuthServiceProvider } from "../src/providers/index.js";
import { User } from "../src/users/user.model.js";

describe("Audit Fixes Verification", () => {
  let db: any;

  beforeAll(async () => {
    db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });

    container.clear();
    new KernelServiceProvider(container).register();

    const provider = new AuthServiceProvider(container);
    provider.register();
    await provider.boot();
  });

  afterAll(async () => {
    if (db) {
      await db.destroy();
    }
  });

  it("supports ApplicationBuilder withAuth() extension", () => {
    const builder = Application.configure().withAuth();
    expect(builder).toBeDefined();
    const app = builder.create();
    expect(app.providers()).toHaveLength(1);
  });

  it("checkSecurity falls back to configured getAuthRoutes().signIn when user is missing", async () => {
    const routes = getAuthRoutes();
    const check = await checkSecurity(null as any, null as any);
    expect(check.satisfied).toBe(false);
    expect(check.redirect).toBe(routes.signIn);
  });

  it("isSystemInstalled parses database count correctly and returns true after user creation", async () => {
    // Before creating user
    const installedBefore = await isSystemInstalled();
    expect(installedBefore).toBe(false);

    // Create a user in database
    await User.create({
      email: "audit-test@vepr.eu",
      name: "Audit User",
      recovery_code: Buffer.from("recovery123"),
    });

    const installedAfter = await isSystemInstalled();
    expect(installedAfter).toBe(true);
  });
});
