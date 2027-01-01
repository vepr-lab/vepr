import { createSign, generateKeyPairSync } from "node:crypto";
import { container } from "@vepr/core";
import { KernelServiceProvider } from "@vepr/core/server";
import { initDatabase } from "@vepr/orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth.service.js";
import { IdentityManager } from "../src/identity/identity.manager.js";
import { AuthServiceProvider } from "../src/providers/auth.provider.js";
import {
  beginOAuthLogin,
  clearAuthStrategies,
  handleOAuthCallback,
  type OAuthStrategy,
  unlinkOAuthIdentity,
} from "../src/strategies/index.js";
import { UserService } from "../src/users/user.service.js";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});

const publicJwk = {
  ...publicKey.export({ format: "jwk" }),
  kid: "test-key",
  alg: "RS256",
  use: "sig",
};

function base64Url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function signIdToken(payload: Record<string, any>): string {
  const header = base64Url(
    JSON.stringify({ alg: "RS256", typ: "JWT", kid: "test-key" }),
  );
  const body = base64Url(JSON.stringify(payload));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${body}`);
  signer.end();
  const signature = signer.sign(privateKey);
  return `${header}.${body}.${base64Url(signature)}`;
}

function jsonResponse(body: any, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

interface MockConfig {
  nonceOverride?: string;
  issuerOverride?: string;
  audienceOverride?: string;
  expired?: boolean;
  providerUserId?: string;
  email?: string;
  tamperSignature?: boolean;
}

function createOidcFetch(config: MockConfig = {}) {
  let nonce: string | null = null;
  let lastTokenBody = "";
  const fetchImpl = (async (url: any, init?: any) => {
    const target = String(url);
    if (target === "https://mock.example/jwks") {
      return jsonResponse({ keys: [publicJwk] });
    }
    if (target === "https://mock.example/token") {
      lastTokenBody = String(init?.body ?? "");
      const now = Math.floor(Date.now() / 1000);
      const token = signIdToken({
        iss: config.issuerOverride ?? "https://mock.example",
        aud: config.audienceOverride ?? "client-id",
        sub: config.providerUserId ?? "oidc-user-1",
        email: config.email ?? "oidc@vepr.eu",
        name: "OIDC User",
        picture: "https://example.com/p.png",
        email_verified: true,
        nonce: config.nonceOverride ?? nonce,
        iat: now - 10,
        exp: config.expired ? now - 600 : now + 300,
      });
      const idToken = config.tamperSignature
        ? `${token.slice(0, -4)}AAAA`
        : token;
      return jsonResponse({
        access_token: "access-token",
        id_token: idToken,
        token_type: "Bearer",
      });
    }
    if (target === "https://mock.example/userinfo") {
      return jsonResponse({
        sub: config.providerUserId ?? "oidc-user-1",
        email: config.email ?? "oidc@vepr.eu",
        name: "OIDC User",
      });
    }
    return jsonResponse({ error: "not_found" }, 404);
  }) as typeof fetch;

  return {
    fetchImpl,
    setNonce: (value: string | null) => {
      nonce = value;
    },
    getTokenBody: () => lastTokenBody,
  };
}

function createOAuth2Fetch() {
  return (async (url: any, init?: any) => {
    const target = String(url);
    if (target === "https://oauth2.example/token") {
      return jsonResponse({
        access_token: "oauth2-access-token",
        token_type: "Bearer",
      });
    }
    if (target === "https://oauth2.example/user") {
      const auth = String(init?.headers?.authorization ?? "");
      expect(auth).toBe("Bearer oauth2-access-token");
      return jsonResponse({
        id: 4242,
        login: "octocat",
        name: "Octo Cat",
        email: "octo@vepr.eu",
        avatar_url: "https://example.com/octo.png",
      });
    }
    return jsonResponse({ error: "not_found" }, 404);
  }) as typeof fetch;
}

async function setupOAuth(
  fetchImpl: typeof fetch,
  extraProviders: Record<string, any> = {},
) {
  const db = initDatabase({
    client: "better-sqlite3",
    connection: { filename: ":memory:" },
    useNullAsDefault: true,
  });
  container.clear();
  new KernelServiceProvider(container).register();
  const provider = new AuthServiceProvider(container, {
    strategies: {
      credentials: { enabled: true },
      oauth: {
        enabled: true,
        fetch: fetchImpl,
        providers: {
          mock: {
            clientId: "client-id",
            clientSecret: "client-secret",
            redirectUri: "https://app.example/auth/callback",
            authorizationEndpoint: "https://mock.example/authorize",
            tokenEndpoint: "https://mock.example/token",
            userInfoEndpoint: "https://mock.example/userinfo",
            jwksUri: "https://mock.example/jwks",
            issuer: "https://mock.example",
            oidc: true,
          },
          ...extraProviders,
        },
      },
    },
  });
  provider.register();
  await provider.boot();
  return { db, provider };
}

beforeEach(() => {
  (globalThis as any).__TEST_OAUTH_PROVIDER__ = undefined;
});

afterEach(async () => {
  await clearAuthStrategies();
});

describe("OAuth/OIDC Strategy", () => {
  it("completes Authorization Code + PKCE + OIDC flow and creates a passwordless user", async () => {
    const mock = createOidcFetch();
    const { db } = await setupOAuth(mock.fetchImpl);
    const strategy = container.resolve;
    expect(strategy).toBeDefined();

    const begin = await beginOAuthLogin({ providerId: "mock" });
    const url = new URL(begin.authorizationUrl);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("client-id");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://app.example/auth/callback",
    );
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBeTruthy();
    expect(url.searchParams.get("state")).toBe(begin.state);
    const nonce = url.searchParams.get("nonce");
    expect(nonce).toBeTruthy();
    mock.setNonce(nonce);

    const result = await handleOAuthCallback({
      state: begin.state,
      code: "auth-code-1",
      providerId: "mock",
    });

    expect(result.status).toBe("SUCCESS");
    if (result.status !== "SUCCESS" || !("identity" in result)) {
      throw new Error("callback failed");
    }
    expect(result.isNewUser).toBe(true);
    expect(result.user.email).toBe("oidc@vepr.eu");
    expect(result.user.password).toBeUndefined();
    expect(result.token).toBeTruthy();
    expect(result.identity.strategyId).toBe("oauth");
    expect(result.identity.providerId).toBe("mock");
    expect(result.identity.providerUserId).toBe("oidc-user-1");

    // PKCE verifier was sent to the token endpoint.
    expect(mock.getTokenBody()).toContain("grant_type=authorization_code");
    expect(mock.getTokenBody()).toContain("code_verifier=");
    expect(mock.getTokenBody()).toContain("code=auth-code-1");

    // Session is stored and readable through the shared session manager.
    const sessionService = await container.resolve(
      (await import("../src/sessions/session.service.js")).SessionService,
    );
    const current = await sessionService.getCurrentSession();
    expect(current.session?.id).toBe(result.session.id);
    expect(current.user?.id).toBe(result.user.id);

    const identities = await container.resolve(IdentityManager);
    const list = await identities.listIdentities(result.user.id);
    expect(list).toHaveLength(1);
    expect(list[0]?.providerUserId).toBe("oidc-user-1");

    await db.destroy();
  });

  it("rejects state reuse and invalid OAuth state", async () => {
    const mock = createOidcFetch();
    const { db } = await setupOAuth(mock.fetchImpl);
    const begin = await beginOAuthLogin({ providerId: "mock" });
    const url = new URL(begin.authorizationUrl);
    mock.setNonce(url.searchParams.get("nonce"));

    const first = await handleOAuthCallback({
      state: begin.state,
      code: "code",
    });
    expect(first.status).toBe("SUCCESS");

    await expect(
      handleOAuthCallback({ state: begin.state, code: "code" }),
    ).rejects.toThrow(/Invalid or expired OAuth state/);

    await expect(
      handleOAuthCallback({ state: "not-a-real-state", code: "code" }),
    ).rejects.toThrow(/Invalid or expired OAuth state/);

    await db.destroy();
  });

  it("rejects ID tokens with wrong nonce, audience, issuer, expiry or signature", async () => {
    const cases: Array<{ name: string; config: MockConfig; error: RegExp }> = [
      { name: "nonce", config: { nonceOverride: "wrong" }, error: /nonce/i },
      {
        name: "audience",
        config: { audienceOverride: "other" },
        error: /audience/i,
      },
      {
        name: "issuer",
        config: { issuerOverride: "https://evil.example" },
        error: /issuer/i,
      },
      { name: "expiry", config: { expired: true }, error: /expired/i },
      {
        name: "signature",
        config: { tamperSignature: true },
        error: /signature/i,
      },
    ];

    for (const testCase of cases) {
      const mock = createOidcFetch(testCase.config);
      const { db } = await setupOAuth(mock.fetchImpl);
      const begin = await beginOAuthLogin({ providerId: "mock" });
      const nonce = new URL(begin.authorizationUrl).searchParams.get("nonce");
      if (testCase.name !== "nonce") mock.setNonce(nonce);

      await expect(
        handleOAuthCallback({ state: begin.state, code: "code" }),
      ).rejects.toThrow(testCase.error);

      await db.destroy();
      await clearAuthStrategies();
    }
  });

  it("does not automatically link accounts by email; explicit linking works", async () => {
    const mock = createOidcFetch({
      email: "existing@vepr.eu",
      providerUserId: "mock-sub-9",
    });
    const { db } = await setupOAuth(mock.fetchImpl);
    const auth = await container.resolve(AuthService);
    const identities = await container.resolve(IdentityManager);

    const signUp = await auth.signUp({
      email: "existing@vepr.eu",
      username: "existing",
      password: "secretpassword123",
      terms: true,
    });
    if (signUp.status !== "SUCCESS") throw new Error("signUp failed");
    const existingUserId = signUp.user.id;

    const begin = await beginOAuthLogin({ providerId: "mock" });
    mock.setNonce(new URL(begin.authorizationUrl).searchParams.get("nonce"));
    await expect(
      handleOAuthCallback({ state: begin.state, code: "code" }),
    ).rejects.toThrow(/already exists.*link/i);

    expect(await identities.listIdentities(existingUserId)).toHaveLength(1);

    // Explicit link flow via begin({ linkUserId }).
    const linkBegin = await beginOAuthLogin({
      providerId: "mock",
      linkUserId: existingUserId,
    });
    mock.setNonce(
      new URL(linkBegin.authorizationUrl).searchParams.get("nonce"),
    );
    const linked = await handleOAuthCallback({
      state: linkBegin.state,
      code: "code",
    });
    expect(linked.status).toBe("SUCCESS");
    if (linked.status !== "SUCCESS" || !("identity" in linked)) {
      throw new Error("link failed");
    }
    expect(linked.user.id).toBe(existingUserId);
    const list = await identities.listIdentities(existingUserId);
    expect(list).toHaveLength(2);
    expect(list.some((identity) => identity.strategyId === "oauth")).toBe(true);

    // Unlink OAuth identity while credentials identity remains.
    await unlinkOAuthIdentity({
      userId: existingUserId,
      identityId: linked.identity.id,
    });
    expect(await identities.listIdentities(existingUserId)).toHaveLength(1);

    await db.destroy();
  });

  it("handles cancelled authorization and supports generic OAuth 2.0 provider", async () => {
    const oauth2Fetch = createOAuth2Fetch();
    const { db } = await setupOAuth(oauth2Fetch, {
      custom: {
        clientId: "oauth2-client",
        clientSecret: "oauth2-secret",
        redirectUri: "https://app.example/callback",
        authorizationEndpoint: "https://oauth2.example/authorize",
        tokenEndpoint: "https://oauth2.example/token",
        userInfoEndpoint: "https://oauth2.example/user",
        oidc: false,
      },
    });

    const beginCancelled = await beginOAuthLogin({ providerId: "mock" });
    const cancelled = await handleOAuthCallback({
      state: beginCancelled.state,
      error: "access_denied",
      errorDescription: "User cancelled",
    });
    expect(cancelled.status).toBe("ERROR");
    if (cancelled.status === "ERROR") {
      expect(cancelled.message).toBe("User cancelled");
    }

    const begin = await beginOAuthLogin({ providerId: "custom" });
    expect(begin.authorizationUrl).not.toContain("nonce=");
    const result = await handleOAuthCallback({
      state: begin.state,
      code: "oauth2-code",
    });
    expect(result.status).toBe("SUCCESS");
    if (result.status !== "SUCCESS" || !("identity" in result)) {
      throw new Error("oauth2 callback failed");
    }
    expect(result.user.email).toBe("octo@vepr.eu");
    expect(result.identity.providerId).toBe("custom");
    expect(result.identity.providerUserId).toBe("4242");

    const strategy = (await import("../src/strategies/index.js"))
      .getAuthStrategyRegistry()
      .get<OAuthStrategy>("oauth");
    expect(strategy?.listProviders()).toEqual(["mock", "custom"]);

    const users = await container.resolve(UserService);
    expect(await users.getUserFromEmail("octo@vepr.eu")).toBeTruthy();

    await db.destroy();
  });

  it("rejects provider errors on the token endpoint and runs flow extensions", async () => {
    const fetchImpl = (async (url: any) => {
      if (String(url) === "https://mock.example/jwks") {
        return jsonResponse({ keys: [publicJwk] });
      }
      if (String(url) === "https://mock.example/token") {
        return jsonResponse({ error: "invalid_grant" }, 400);
      }
      return jsonResponse({}, 404);
    }) as typeof fetch;
    const { db } = await setupOAuth(fetchImpl);
    const events: string[] = [];
    const { clearAuthFlowExtensions, registerAuthFlowExtension } = await import(
      "../src/extensibility/flows.js"
    );
    registerAuthFlowExtension({
      id: "oauth-audit",
      supports: (flow) => flow === "oauth.begin" || flow === "oauth.callback",
      before: (context) => {
        events.push(`${context.flow}:before`);
      },
      after: (context) => {
        events.push(`${context.flow}:after`);
      },
    });

    const begin = await beginOAuthLogin({ providerId: "mock" });
    await expect(
      handleOAuthCallback({ state: begin.state, code: "bad-code" }),
    ).rejects.toThrow(/token exchange failed/i);

    expect(events).toContain("oauth.begin:before");
    expect(events).toContain("oauth.begin:after");
    expect(events).toContain("oauth.callback:before");
    clearAuthFlowExtensions();
    await db.destroy();
  });
});
