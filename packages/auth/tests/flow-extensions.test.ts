import { container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { afterEach, describe, expect, it } from "vitest";
import {
  bindAuthContext,
  getAuthRoutes,
} from "../src/extensibility/context.js";
import {
  type AuthFlowContext,
  clearAuthFlowExtensions,
  defineAuthFlowExtension,
  listAuthFlowExtensions,
  registerAuthFlowExtension,
  runAuthFlow,
  unregisterAuthFlowExtension,
} from "../src/extensibility/flows.js";

describe("Auth Flow Extensions", () => {
  const cleanup: string[] = [];

  const register = (ext: Parameters<typeof registerAuthFlowExtension>[0]) => {
    registerAuthFlowExtension(ext as any);
    cleanup.push((ext as any).id);
  };

  afterEach(() => {
    clearAuthFlowExtensions();
    cleanup.length = 0;
  });

  it("runs only extensions that support the flow, in deterministic order", async () => {
    const calls: string[] = [];
    register({
      id: "first",
      supports: (flow) => flow === "credentials.login",
      before: () => {
        calls.push("first:before");
      },
      after: () => {
        calls.push("first:after");
      },
    });
    register({
      id: "second",
      supports: (flow) => flow === "credentials.login",
      before: () => {
        calls.push("second:before");
      },
      after: () => {
        calls.push("second:after");
      },
    });
    register({
      id: "other-flow",
      supports: (flow) => flow === "custom.flow",
      before: () => {
        calls.push("other:before");
      },
    });

    await runAuthFlow("credentials.login", "before", {
      flow: "credentials.login",
      strategyId: "credentials",
    });
    await runAuthFlow("credentials.login", "after", {
      flow: "credentials.login",
      strategyId: "credentials",
    });
    expect(calls).toEqual([
      "first:before",
      "second:before",
      "first:after",
      "second:after",
    ]);
  });

  it("supports multiple flows, unregister, and custom flow IDs", async () => {
    const seen: string[] = [];
    register({
      id: "multi",
      supports: (flow) => ["oauth.begin", "custom.sso"].includes(flow),
      before: (context) => {
        seen.push(context.flow);
      },
    });

    await runAuthFlow("oauth.begin", "before", {
      flow: "oauth.begin",
      strategyId: "oauth",
      providerId: "google",
    });
    await runAuthFlow("custom.sso", "before", {
      flow: "custom.sso",
      strategyId: "sso",
    });
    await runAuthFlow("credentials.login", "before", {
      flow: "credentials.login",
      strategyId: "credentials",
    });
    expect(seen).toEqual(["oauth.begin", "custom.sso"]);

    expect(unregisterAuthFlowExtension("multi")).toBe(true);
    expect(unregisterAuthFlowExtension("multi")).toBe(false);
    await runAuthFlow("oauth.begin", "before", {
      flow: "oauth.begin",
      strategyId: "oauth",
      providerId: "google",
    });
    expect(seen).toHaveLength(2);
  });

  it("propagates errors from before and after hooks and stops the pipeline", async () => {
    const calls: string[] = [];
    register({
      id: "bad-before",
      supports: () => true,
      before: () => {
        calls.push("bad-before");
        throw new Error("before boom");
      },
      after: () => {
        calls.push("bad-before:after");
      },
    });
    register({
      id: "never",
      supports: () => true,
      before: () => {
        calls.push("never");
      },
    });

    await expect(
      runAuthFlow("credentials.login", "before", {
        flow: "credentials.login",
        strategyId: "credentials",
      }),
    ).rejects.toThrow("before boom");
    expect(calls).toEqual(["bad-before"]);

    clearAuthFlowExtensions();
    cleanup.length = 0;
    register({
      id: "bad-after",
      supports: () => true,
      after: () => {
        throw new Error("after boom");
      },
    });
    await expect(
      runAuthFlow("oauth.callback", "after", {
        flow: "oauth.callback",
        strategyId: "oauth",
        providerId: "google",
      }),
    ).rejects.toThrow("after boom");
  });

  it("registers by id and exposes typed context helper", async () => {
    const contexts: AuthFlowContext<"credentials.login">[] = [];
    registerAuthFlowExtension(
      defineAuthFlowExtension<"credentials.login">({
        id: "typed-extension",
        supports: (flow) => flow === "credentials.login",
        after: (context) => {
          contexts.push(context);
        },
      }),
    );
    expect(
      listAuthFlowExtensions().some((e) => e.id === "typed-extension"),
    ).toBe(true);
    await runAuthFlow("credentials.login", "after", {
      flow: "credentials.login",
      strategyId: "credentials",
      userId: "u1",
    });
    expect(contexts[0]?.userId).toBe("u1");
  });
});

describe("Auth Flow Extensions in Credentials lifecycle", () => {
  it("runs login and register extensions with safe context (no password)", async () => {
    const { initDatabase } = await import("@vepr/orm");
    const db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });
    container.clear();
    new KernelServiceProvider(container).register();
    const { AuthServiceProvider } = await import(
      "../src/providers/auth.provider.js"
    );
    const provider = new AuthServiceProvider(container);
    provider.register();
    await provider.boot();

    const { AuthService } = await import("../src/auth.service.js");
    const auth = await container.resolve(AuthService);

    const events: Array<{ id: string; stage: string; keys: string[] }> = [];
    registerAuthFlowExtension({
      id: "audit",
      supports: (flow) =>
        flow === "credentials.login" ||
        flow === "credentials.register" ||
        flow === "credentials.password-reset",
      before: (context: any) => {
        if (context.flow === "credentials.password-reset") return;
        events.push({
          id: context.flow,
          stage: "before",
          keys: Object.keys(context),
        });
      },
      after: (context: any) => {
        if (context.flow === "credentials.password-reset") return;
        events.push({
          id: context.flow,
          stage: "after",
          keys: Object.keys(context),
        });
      },
    });

    const signUp = await auth.signUp({
      email: "flow@vepr.eu",
      username: "flowuser",
      password: "secretpassword123",
      terms: true,
    });
    expect(signUp.status).toBe("SUCCESS");
    const signIn = await auth.signIn({
      email: "flow@vepr.eu",
      password: "secretpassword123",
    });
    expect(signIn.status).toBe("SUCCESS");

    expect(events.map((e) => `${e.id}:${e.stage}`)).toEqual([
      "credentials.register:before",
      "credentials.register:after",
      "credentials.login:before",
      "credentials.login:after",
    ]);
    for (const event of events) {
      expect(event.keys).not.toContain("password");
      expect(event.keys).not.toContain("token");
    }

    clearAuthFlowExtensions();
    await db.destroy();
  });

  it("aborts login when a before extension throws", async () => {
    const { initDatabase } = await import("@vepr/orm");
    const db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });
    container.clear();
    new KernelServiceProvider(container).register();
    const { AuthServiceProvider } = await import(
      "../src/providers/auth.provider.js"
    );
    const provider = new AuthServiceProvider(container);
    provider.register();
    await provider.boot();
    const { AuthService } = await import("../src/auth.service.js");
    const auth = await container.resolve(AuthService);
    await auth.signUp({
      email: "blocked@vepr.eu",
      username: "blocked",
      password: "secretpassword123",
      terms: true,
    });

    registerAuthFlowExtension({
      id: "blocker",
      supports: (flow) => flow === "credentials.login",
      before: () => {
        throw new Error("blocked by policy");
      },
    });

    await expect(
      auth.signIn({
        email: "blocked@vepr.eu",
        password: "secretpassword123",
      }),
    ).rejects.toThrow("blocked by policy");

    clearAuthFlowExtensions();
    await db.destroy();
  });

  it("keeps identity and session augmenters working alongside flow extensions", async () => {
    const {
      augmentSession,
      registerIdentityAugmenter,
      registerSessionAugmenter,
      unregisterIdentityAugmenter,
      unregisterSessionAugmenter,
    } = await import("../src/extensibility/index.js");
    const { setUserAsEmailVerifiedIfEmailMatches } = await import(
      "../src/users/user.facade.js"
    );
    const {
      registerAuthValidator,
      registerSecurityRequirement,
      checkSecurity,
      unregisterAuthValidator,
      unregisterSecurityRequirement,
    } = await import("../src/extensibility/logic.js");

    const id = `test:${Date.now()}`;
    registerIdentityAugmenter(`${id}:identity`, async () => ({
      roles: ["tester"],
    }));
    registerSessionAugmenter(`${id}:session`, async (session) => ({
      flags: { ...(session as any).flags, extended: true },
    }));
    const augmented = await augmentSession({
      id: "s1",
      userId: "u1",
      expiresAt: new Date(),
    });
    expect((augmented as any).flags.extended).toBe(true);

    registerAuthValidator(`${id}:validator`, async () => null);
    registerSecurityRequirement(`${id}:req`, async () => ({ satisfied: true }));
    const security = await checkSecurity(
      { id: "s1", userId: "u1", expiresAt: new Date() },
      { id: "u1", email: "x@vepr.eu" } as any,
    );
    expect(security.satisfied).toBe(true);

    expect(unregisterIdentityAugmenter(`${id}:identity`)).toBe(true);
    expect(unregisterSessionAugmenter(`${id}:session`)).toBe(true);
    expect(unregisterAuthValidator(`${id}:validator`)).toBe(true);
    expect(unregisterSecurityRequirement(`${id}:req`)).toBe(true);
    expect(typeof setUserAsEmailVerifiedIfEmailMatches).toBe("function");
  });

  it("removed password reset session augmenter API is gone", async () => {
    const aug = await import("../src/extensibility/augment.js");
    expect("registerPasswordResetSessionAugmenter" in aug).toBe(false);
    expect("unregisterPasswordResetSessionAugmenter" in aug).toBe(false);
    expect("passwordResetSessionAugmenters" in aug).toBe(false);
    // Auth context still binds routes for checkSecurity.
    expect(getAuthRoutes().signIn).toBe("/signin");
    expect(typeof bindAuthContext).toBe("function");
  });
});
