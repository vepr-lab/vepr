import { container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase, runMigrations } from "@vepr/orm";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth.service.js";
import { IdentityManager } from "../src/identity/identity.manager.js";
import { AuthIdentityModel } from "../src/identity/identity.model.js";
import * as m0001 from "../src/migrations/0001_create_auth_tables.js";
import { runAuthMigrations } from "../src/migrations/index.js";
import { PasswordResetSession } from "../src/password-reset/password-reset-session.model.js";
import { AuthServiceProvider } from "../src/providers/auth.provider.js";
import { Session } from "../src/sessions/session.model.js";
import { User } from "../src/users/user.model.js";
import { EmailVerification } from "../src/verification/email-verification.model.js";

describe("Auth migration 0002 (legacy data to AuthIdentity)", () => {
  let db: any;
  const legacyPassword = "legacyPass123";
  let hashedPassword = "";

  beforeAll(async () => {
    db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });
    hashedPassword = await bcrypt.hash(legacyPassword, 4);

    // Simulate a database that already ran only the legacy schema (0001).
    await runMigrations("auth", [m0001]);

    await User.create({
      id: "legacy-with-password",
      email: "legacy@vepr.eu",
      name: "Legacy User",
      password: hashedPassword,
      recovery_code: Buffer.from("encrypted-recovery"),
      emailVerifiedAt: new Date(),
    });
    await User.create({
      id: "legacy-without-password",
      email: "passwordless@vepr.eu",
      name: "Passwordless User",
      password: null as any,
      recovery_code: Buffer.from("encrypted-recovery-2"),
    });
    await Session.create({
      id: "existing-session-id",
      userId: "legacy-with-password",
      metadata: { from: "legacy" },
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    await EmailVerification.create({
      id: "existing-verification",
      userId: "legacy-with-password",
      email: "legacy@vepr.eu",
      code: "ABC123",
      expiresAt: new Date(Date.now() + 600_000),
    });
    await PasswordResetSession.create({
      id: "existing-reset",
      userId: "legacy-with-password",
      email: "legacy@vepr.eu",
      code: "XYZ789",
      expiresAt: new Date(Date.now() + 600_000),
    });
  });

  afterAll(async () => {
    if (db) await db.destroy();
  });

  it("migrates existing users, preserves sessions and verification data", async () => {
    await runAuthMigrations();

    const identities = await AuthIdentityModel.query().get();
    expect(identities).toHaveLength(1);
    const row = identities[0]?.toJSON() as Record<string, any>;
    expect(row.userId ?? row.user_id).toBe("legacy-with-password");
    expect(row.strategyId ?? row.strategy_id).toBe("credentials");
    expect(row.providerId ?? row.provider_id).toBe("");
    expect(row.providerUserId ?? row.provider_user_id).toBe("legacy@vepr.eu");
    expect(row.secret).toBe(hashedPassword);

    // Passwordless user has no credentials identity.
    const passwordless = await AuthIdentityModel.where(
      "user_id",
      "legacy-without-password",
    ).get();
    expect(passwordless).toHaveLength(0);

    // Existing sessions, verification and reset records survive untouched.
    expect(await Session.find("existing-session-id")).toBeTruthy();
    expect(await EmailVerification.find("existing-verification")).toBeTruthy();
    expect(await PasswordResetSession.find("existing-reset")).toBeTruthy();

    // Migration is idempotent.
    await runAuthMigrations();
    expect(await AuthIdentityModel.query().count()).toBe(1);
  });

  it("allows legacy user sign in after migration and supports multiple identities", async () => {
    container.clear();
    new KernelServiceProvider(container).register();
    const provider = new AuthServiceProvider(container);
    provider.register();
    await provider.boot();

    const auth = await container.resolve(AuthService);
    const signIn = await auth.signIn({
      email: "legacy@vepr.eu",
      password: legacyPassword,
    });
    expect(signIn.status).toBe("SUCCESS");
    if (signIn.status !== "SUCCESS") throw new Error("legacy sign in failed");
    expect(signIn.user.id).toBe("legacy-with-password");

    const identities = await container.resolve(IdentityManager);
    await identities.linkIdentity("legacy-with-password", {
      strategyId: "oauth",
      providerId: "google",
      providerUserId: "legacy-google-sub",
    });
    const list = await identities.listIdentities("legacy-with-password");
    expect(list).toHaveLength(2);
    expect(
      await identities.findUserByIdentity({
        strategyId: "oauth",
        providerId: "google",
        providerUserId: "legacy-google-sub",
      }),
    ).toBe("legacy-with-password");
  });
});
