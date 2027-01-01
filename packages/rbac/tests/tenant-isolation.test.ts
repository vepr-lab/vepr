import { Container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RbacService, RbacServiceProvider } from "../src/index.js";
import { subject } from "../src/subjects/subject.types.js";

describe("Tenant isolation", () => {
  let db: any;
  let container: Container;
  let service: RbacService;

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
    service = await container.resolve(RbacService);
  });

  afterAll(async () => {
    if (db) await db.destroy();
  });

  it("denies access across tenants", async () => {
    const role = await service.createRole("trole", "Tenant role");
    const perm = await service.createPermission("t:read", "Tenant read");
    await service.assignPermissionToRole(role.id, perm.id);
    await service.assignmentsRepo.createRoleAssignment({
      subject: subject("u", "user"),
      roleId: role.id,
      tenantId: "tenant-a",
    });
    const allowed = await service.can(subject("u", "user"), "t:read", {
      tenantId: "tenant-b",
    });
    expect(allowed).toBe(false);
    const allowed2 = await service.can(subject("u", "user"), "t:read", {
      tenantId: "tenant-a",
    });
    expect(allowed2).toBe(true);
  });
});
