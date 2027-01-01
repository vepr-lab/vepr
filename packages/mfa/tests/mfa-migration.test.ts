import { initDatabase } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runMfaMigrations } from "../src/migrations/index.js";
import { MfaFactor } from "../src/models/mfa-factor.model.js";

describe("MFA migrations", () => {
  let db: any;
  beforeAll(async () => {
    db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });
  });
  afterAll(async () => {
    if (db) await db.destroy();
  });

  it("creates tables and supports CRUD", async () => {
    await runMfaMigrations();
    const rec = await MfaFactor.create({
      id: "f1",
      userId: "u1",
      driverId: "totp",
      type: "totp",
      name: "My TOTP",
      secretEncrypted: "abc",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(rec).toBeTruthy();
    const found = await MfaFactor.find("f1");
    expect(found).toBeTruthy();
    // idempotent
    await runMfaMigrations();
  });
});
