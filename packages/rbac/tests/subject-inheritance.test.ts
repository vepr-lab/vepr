import { Container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RbacService, RbacServiceProvider } from "../src/index.js";
import { registerSubjectRelationProvider } from "../src/relationships/subject-relation.registry.js";
import { subject } from "../src/subjects/subject.types.js";

describe("Subject inheritance", () => {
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

    registerSubjectRelationProvider({
      id: "team-to-user",
      getParents: async (s) => {
        if (s.type === "user" && s.id === "u1")
          return [subject("team1", "team")];
        return [];
      },
    });
  });

  afterAll(async () => {
    if (db) await db.destroy();
  });

  it("user inherits team role", async () => {
    const role = await service.createRole("teamrole", "Team role");
    const perm = await service.createPermission("team:read", "Team read");
    await service.assignPermissionToRole(role.id, perm.id);
    await service.assignmentsRepo.createRoleAssignment({
      subject: subject("team1", "team"),
      roleId: role.id,
    });
    const allowed = await service.can(subject("u1", "user"), "team:read");
    expect(allowed).toBe(true);
  });
});
