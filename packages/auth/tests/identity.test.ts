import { container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth.service.js";
import { IdentityManager } from "../src/identity/identity.manager.js";
import { AuthServiceProvider } from "../src/providers/auth.provider.js";
import { UserService } from "../src/users/user.service.js";

describe("Identity System", () => {
  let db: any;
  let identities: IdentityManager;
  let users: UserService;
  let auth: AuthService;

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
    identities = await container.resolve(IdentityManager);
    users = await container.resolve(UserService);
    auth = await container.resolve(AuthService);
  });

  afterAll(async () => {
    if (db) await db.destroy();
  });

  it("creates a credentials identity on sign up and uses it on sign in", async () => {
    const result = await auth.signUp({
      email: "identity@vepr.eu",
      username: "identityuser",
      password: "secretpassword123",
      terms: true,
    });
    expect(result.status).toBe("SUCCESS");
    if (result.status !== "SUCCESS") throw new Error("signUp failed");

    const list = await identities.listIdentities(result.user.id);
    expect(list).toHaveLength(1);
    expect(list[0]?.strategyId).toBe("credentials");
    expect(list[0]?.providerId).toBeNull();
    expect(list[0]?.providerUserId).toBe("identity@vepr.eu");
    expect(list[0]?.secret).toBeTruthy();

    const signIn = await auth.signIn({
      email: "identity@vepr.eu",
      password: "secretpassword123",
    });
    expect(signIn.status).toBe("SUCCESS");
  });

  it("supports passwordless users with multiple identities and explicit linking", async () => {
    const user = await users.createOAuthUser(
      "oauthuser@vepr.eu",
      "OAuth User",
      "https://example.com/avatar.png",
    );
    expect(user.password ?? null).toBeNull();
    expect(await identities.listIdentities(user.id)).toHaveLength(0);

    const google = await identities.linkIdentity(user.id, {
      strategyId: "oauth",
      providerId: "google",
      providerUserId: "google-sub-1",
      metadata: { email: "oauthuser@vepr.eu" },
    });
    const github = await identities.linkIdentity(user.id, {
      strategyId: "oauth",
      providerId: "github",
      providerUserId: "github-sub-1",
    });
    const list = await identities.listIdentities(user.id);
    expect(list).toHaveLength(2);
    expect(
      await identities.findUserByIdentity({
        strategyId: "oauth",
        providerId: "google",
        providerUserId: "google-sub-1",
      }),
    ).toBe(user.id);

    // Same identity for same user is idempotent.
    const again = await identities.linkIdentity(user.id, {
      strategyId: "oauth",
      providerId: "google",
      providerUserId: "google-sub-1",
    });
    expect(again.id).toBe(google.id);

    await identities.unlinkIdentity(user.id, github.id);
    expect(await identities.listIdentities(user.id)).toHaveLength(1);

    // Removing the last identity is refused by default.
    await expect(identities.unlinkIdentity(user.id, google.id)).rejects.toThrow(
      /last authentication identity/i,
    );
  });

  it("detects providerUserId conflicts and refuses cross-account linking", async () => {
    const first = await users.createOAuthUser("first@vepr.eu", "First");
    const second = await users.createOAuthUser("second@vepr.eu", "Second");

    await identities.linkIdentity(first.id, {
      strategyId: "oauth",
      providerId: "google",
      providerUserId: "shared-sub",
    });

    await expect(
      identities.linkIdentity(second.id, {
        strategyId: "oauth",
        providerId: "google",
        providerUserId: "shared-sub",
      }),
    ).rejects.toThrow(/already linked/i);

    await expect(
      identities.createIdentity({
        userId: second.id,
        strategyId: "oauth",
        providerId: "google",
        providerUserId: "shared-sub",
      }),
    ).rejects.toThrow(/already exists/i);

    expect(await identities.listIdentities(second.id)).toHaveLength(0);
  });
});
