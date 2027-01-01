import { container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { afterEach, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth.service.js";
import { PASSWORD_HASHER } from "../src/crypto/contracts.js";
import { AuthServiceProvider } from "../src/providers/auth.provider.js";
import {
  type AuthStrategy,
  type AuthStrategyContext,
  authStrategyRegistry,
  CredentialsStrategy,
  clearAuthStrategies,
  getAuthStrategyRegistry,
  OAuthStrategy,
  registerAuthStrategy,
  resolveAuthConfig,
  unregisterAuthStrategy,
} from "../src/strategies/index.js";

const initialized: string[] = [];

function createTestStrategy(id: string, failInit = false): AuthStrategy {
  return {
    id,
    type: "custom",
    capabilities: { login: true, customFlag: true },
    async initialize(_context: AuthStrategyContext) {
      if (failInit) throw new Error("init failed");
      initialized.push(id);
    },
    async dispose() {
      initialized.push(`dispose:${id}`);
    },
  };
}

async function setup(config?: any) {
  const db = initDatabase({
    client: "better-sqlite3",
    connection: { filename: ":memory:" },
    useNullAsDefault: true,
  });
  container.reset();
  new KernelServiceProvider(container).register();
  const provider = new AuthServiceProvider(container, config);
  provider.register();
  await provider.boot();
  return { db, provider };
}

afterEach(async () => {
  initialized.length = 0;
  await clearAuthStrategies();
});

describe("Auth configuration", () => {
  it("defaults to credentials only and disables OAuth", () => {
    const resolved = resolveAuthConfig();
    expect(resolved.credentials).toEqual({
      enabled: true,
      registration: true,
      passwordReset: true,
      emailVerification: true,
    });
    expect(resolved.oauth.enabled).toBe(false);
    expect(resolved.sessions.enabled).toBe(true);
  });

  it("validates only active strategies", () => {
    expect(() =>
      resolveAuthConfig({
        strategies: {
          credentials: { enabled: false },
          oauth: {
            enabled: false,
            providers: { google: { clientId: "", clientSecret: "" } },
          },
        },
      }),
    ).not.toThrow();

    expect(() =>
      resolveAuthConfig({
        strategies: { oauth: { enabled: true, providers: {} } },
      }),
    ).toThrow(/no providers/i);

    expect(() =>
      resolveAuthConfig({
        strategies: {
          oauth: {
            enabled: true,
            providers: { google: { clientId: "id", clientSecret: "" } },
          },
        },
      }),
    ).toThrow(/clientSecret/);

    // Credentials flags are not required for OAuth-only apps.
    expect(() =>
      resolveAuthConfig({
        strategies: {
          oauth: {
            enabled: true,
            providers: { google: { clientId: "id", clientSecret: "secret" } },
          },
        },
      }),
    ).not.toThrow();
  });
});

describe("Strategy System", () => {
  it("supports credentials only with full capabilities", async () => {
    const { db } = await setup();
    const registry = getAuthStrategyRegistry();
    expect(registry.get("credentials")).toBeInstanceOf(CredentialsStrategy);
    expect(registry.isEnabled("credentials")).toBe(true);
    expect(registry.isInitialized("credentials")).toBe(true);
    expect(registry.isEnabled("oauth")).toBe(false);
    expect(registry.isInitialized("oauth")).toBe(false);
    expect(registry.hasCapability("credentials", "login")).toBe(true);
    expect(registry.hasCapability("credentials", "passwordReset")).toBe(true);
    await db.destroy();
  });

  it("supports OAuth only without password hasher or credentials features", async () => {
    const { db } = await setup({
      strategies: {
        credentials: { enabled: false },
        oauth: {
          enabled: true,
          providers: { google: { clientId: "id", clientSecret: "secret" } },
        },
      },
    });
    const registry = getAuthStrategyRegistry();
    expect(registry.isEnabled("oauth")).toBe(true);
    expect(registry.isInitialized("oauth")).toBe(true);
    expect(registry.get("oauth")).toBeInstanceOf(OAuthStrategy);
    expect(registry.isEnabled("credentials")).toBe(false);
    expect(registry.isInitialized("credentials")).toBe(false);
    expect(container.has(PASSWORD_HASHER)).toBe(false);

    const auth = await container.resolve(AuthService);
    const result = await auth.signIn({
      email: "any@vepr.eu",
      password: "anything123",
    });
    expect(result.status).toBe("ERROR");

    const credentials = registry.get<CredentialsStrategy>("credentials");
    await expect(
      credentials?.authenticate({
        email: "any@vepr.eu",
        password: "anything123",
      }),
    ).rejects.toThrow(/disabled/i);
    await db.destroy();
  });

  it("supports credentials + OAuth together", async () => {
    const { db } = await setup({
      strategies: {
        oauth: {
          enabled: true,
          providers: {
            google: { clientId: "id", clientSecret: "secret" },
            github: { clientId: "gh-id", clientSecret: "gh-secret" },
          },
        },
      },
    });
    const registry = getAuthStrategyRegistry();
    expect(registry.isEnabled("credentials")).toBe(true);
    expect(registry.isInitialized("credentials")).toBe(true);
    expect(registry.isEnabled("oauth")).toBe(true);
    expect(registry.isInitialized("oauth")).toBe(true);
    const oauth = registry.get<OAuthStrategy>("oauth");
    expect(oauth?.listProviders()).toEqual(["google", "github"]);
    expect(oauth?.capabilities.accountLinking).toBe(true);
    expect(oauth?.capabilities.password).toBe(false);
    await db.destroy();
  });

  it("supports a custom strategy and respects disabled config", async () => {
    registerAuthStrategy(createTestStrategy("custom-enabled"));
    registerAuthStrategy(createTestStrategy("custom-disabled"));
    registerAuthStrategy(createTestStrategy("custom-default"));
    const { db } = await setup({
      strategies: {
        credentials: { enabled: false },
        "custom-enabled": { enabled: true },
        "custom-disabled": { enabled: false },
      },
    });
    const registry = getAuthStrategyRegistry();
    expect(initialized).toEqual(["custom-enabled", "custom-default"]);
    expect(registry.isInitialized("custom-enabled")).toBe(true);
    expect(registry.isInitialized("custom-disabled")).toBe(false);
    expect(registry.isInitialized("custom-default")).toBe(true);
    expect(registry.hasCapability("custom-enabled", "customFlag")).toBe(true);
    await db.destroy();
  });

  it("reports initialization errors and does not mark strategy initialized", async () => {
    registerAuthStrategy(createTestStrategy("broken", true));
    await expect(
      setup({
        strategies: { credentials: { enabled: false } },
      }),
    ).rejects.toThrow(/Failed to initialize auth strategy "broken"/);
    expect(getAuthStrategyRegistry().isInitialized("broken")).toBe(false);
  });

  it("handles registration conflicts, unregister and capabilities", () => {
    const registry = authStrategyRegistry;
    const first = createTestStrategy("dup-strategy");
    registry.register(first);
    expect(() => registry.register(createTestStrategy("dup-strategy"))).toThrow(
      /already registered/,
    );
    expect(() => registry.register("other-id", first)).toThrow(/mismatch/);

    expect(registry.unregister("dup-strategy")).toBe(true);
    expect(registry.unregister("dup-strategy")).toBe(false);
    expect(registry.get("dup-strategy")).toBeUndefined();
    expect(registry.isEnabled("missing")).toBe(false);
    expect(registry.hasCapability("missing", "login")).toBe(false);

    registerAuthStrategy("dup-strategy", createTestStrategy("dup-strategy"));
    expect(unregisterAuthStrategy("dup-strategy")).toBe(true);
  });

  it("initializes credentials with registration disabled", async () => {
    const { db } = await setup({
      strategies: {
        credentials: { registration: false, passwordReset: false },
      },
    });
    const auth = await container.resolve(AuthService);
    const result = await auth.signUp({
      email: "nope@vepr.eu",
      username: "nope",
      password: "secretpassword123",
      terms: true,
    });
    expect(result.status).toBe("ERROR");
    if (result.status === "ERROR") {
      expect(result.message).toMatch(/registration is disabled/i);
    }
    const registry = getAuthStrategyRegistry();
    expect(registry.hasCapability("credentials", "registration")).toBe(false);
    expect(registry.hasCapability("credentials", "passwordReset")).toBe(false);
    await db.destroy();
  });
});
