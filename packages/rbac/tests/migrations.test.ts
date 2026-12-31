import { Container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { getKnex, initDatabase } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { rbacMigrations, runRbacMigrations } from "../src/migrations/index.js";
import { RbacServiceProvider } from "../src/providers/index.js";

describe("RBAC Migrations", () => {
  let db: any;

  beforeAll(async () => {
    db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });
  });

  afterAll(async () => {
    if (db) {
      await db.destroy();
    }
  });

  it("exports valid knex migration functions in definition array", () => {
    expect(rbacMigrations).toBeDefined();
    expect(Array.isArray(rbacMigrations)).toBe(true);
    expect(rbacMigrations.length).toBeGreaterThan(0);

    for (const migration of rbacMigrations) {
      expect(typeof migration.name).toBe("string");
      expect(typeof migration.up).toBe("function");
      expect(typeof migration.down).toBe("function");
    }
  });

  it("applies migrations successfully through runRbacMigrations", async () => {
    const knex = getKnex();
    await runRbacMigrations();

    const tables = await knex("sqlite_master")
      .select("name")
      .where("type", "table");

    const tableNames = tables.map((t: any) => t.name);

    expect(tableNames).toContain("roles");
    expect(tableNames).toContain("permissions");
    expect(tableNames).toContain("users_to_roles");
    expect(tableNames).toContain("users_to_permissions");
    expect(tableNames).toContain("roles_to_permissions");
  });

  it("automatically creates RBAC tables during RbacServiceProvider.boot()", async () => {
    const freshDb = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });

    const container = new Container();
    new KernelServiceProvider(container).register();

    const provider = new RbacServiceProvider(container);
    provider.register();
    await provider.boot();

    const knex = getKnex();
    expect(await knex.schema.hasTable("roles")).toBe(true);
    expect(await knex.schema.hasTable("permissions")).toBe(true);
    expect(await knex.schema.hasTable("users_to_roles")).toBe(true);

    await freshDb.destroy();
  });
});
