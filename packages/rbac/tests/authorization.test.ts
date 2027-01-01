import { Container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RbacService, RbacServiceProvider } from "../src/index.js";
import { registerPolicy } from "../src/policies/policy.registry.js";
import type { Policy, PolicyContext } from "../src/policies/policy.types.js";
import { subject } from "../src/subjects/subject.types.js";

describe("Authorization engine", () => {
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

  it("allows when role grants permission", async () => {
    const role = await service.createRole("editor", "Editor");
    const perm = await service.createPermission("posts:read", "Read posts");
    await service.assignPermissionToRole(role.id, perm.id);
    await service.assignmentsRepo.createRoleAssignment({
      subject: subject("u1", "user"),
      roleId: role.id,
    });
    const allowed = await service.can(subject("u1", "user"), "posts:read");
    expect(allowed).toBe(true);
  });

  it("denies explicit deny grant", async () => {
    const s = subject("u2", "user");
    await service.assignmentsRepo.createPermissionGrant({
      subject: s,
      permission: "posts:read",
      effect: "deny",
    });
    const allowed = await service.can(s, "posts:read");
    expect(allowed).toBe(false);
    const decision = await service.explain(s, "posts:read");
    expect(decision.reasonCode).toBe("DENY_EXPLICIT");
  });

  it("denies by policy", async () => {
    const role = await service.createRole("writer", "Writer");
    const perm = await service.createPermission("posts:write", "Write posts");
    await service.assignPermissionToRole(role.id, perm.id);
    await service.assignmentsRepo.createRoleAssignment({
      subject: subject("u3", "user"),
      roleId: role.id,
    });
    const policy: Policy = {
      id: "deny-all-writes",
      priority: 10,
      evaluate: async (_ctx: PolicyContext) => ({
        effect: "deny",
        reason: "blocked",
      }),
    };
    registerPolicy(policy);
    const allowed = await service.can(subject("u3", "user"), "posts:write");
    expect(allowed).toBe(false);
    const decision = await service.explain(
      subject("u3", "user"),
      "posts:write",
    );
    expect(decision.reasonCode).toBe("DENY_POLICY");
  });

  it("default deny when no allow", async () => {
    const allowed = await service.can(subject("u4", "user"), "nope:perm");
    expect(allowed).toBe(false);
  });
});
