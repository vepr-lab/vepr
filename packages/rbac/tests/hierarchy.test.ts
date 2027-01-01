import { Container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RbacService, RbacServiceProvider } from "../src/index.js";
import { subject } from "../src/subjects/subject.types.js";

describe("Role hierarchy", () => {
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

  it("child inherits parent permissions", async () => {
    const parent = await service.createRole("parent", "Parent");
    const child = await service.createRole("child", "Child");
    const perm = await service.createPermission("x:read", "Read x");
    await service.assignPermissionToRole(parent.id, perm.id);
    await service.hierarchy.addEdge(parent.id, child.id);
    await service.assignmentsRepo.createRoleAssignment({
      subject: subject("u", "user"),
      roleId: child.id,
    });
    const allowed = await service.can(subject("u", "user"), "x:read");
    expect(allowed).toBe(true);
  });

  it("cycle rejected", async () => {
    const a = await service.createRole("a", "A");
    const b = await service.createRole("b", "B");
    await service.hierarchy.addEdge(a.id, b.id);
    await expect(service.hierarchy.addEdge(b.id, a.id)).rejects.toThrow();
  });
});
