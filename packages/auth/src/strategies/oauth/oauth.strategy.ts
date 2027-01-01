import { createHash, randomBytes, randomUUID } from "node:crypto";
import { AppError, eventBus } from "@vepr/core";
import { AUTH_OUTBOX_SERVICE } from "../../background/contracts.js";
import type { AuthOutboxService } from "../../background/outbox.service.js";
import { withAuthTransaction } from "../../background/transaction.js";
import type { AuthResponse, SessionFlags } from "../../entities.js";
import { runAuthFlow } from "../../extensibility/flows.js";
import {
  authValidators,
  performFullUserAugmentation,
} from "../../extensibility/logic.js";
import type { AuthIdentity } from "../../identity/contracts.js";
import type { ResolvedOAuthConfig } from "../config.js";
import type {
  AuthStrategy,
  AuthStrategyCapabilities,
  AuthStrategyContext,
} from "../contracts.js";
import { verifyIdToken } from "./oidc.js";
import {
  mapDefaultOAuthProfile,
  type OAuthProfile,
  type ResolvedOAuthProvider,
  resolveOAuthProvider,
} from "./providers.js";

export interface OAuthBeginInput {
  providerId: string;
  redirectUri?: string;
  returnTo?: string;
  linkUserId?: string;
}

export interface OAuthBeginResult {
  authorizationUrl: string;
  state: string;
  providerId: string;
  expiresAt: Date;
}

export interface OAuthCallbackInput {
  state: string;
  code?: string;
  providerId?: string;
  error?: string;
  errorDescription?: string;
  redirectUri?: string;
  fetchImpl?: typeof fetch;
}

export interface OAuthCallbackSuccess
  extends Extract<AuthResponse, { status: "SUCCESS" }> {
  identity: AuthIdentity;
  providerId: string;
  returnTo?: string;
  isNewUser: boolean;
}

export type OAuthCallbackResult =
  | OAuthCallbackSuccess
  | Extract<AuthResponse, { status: "ERROR" }>
  | Extract<AuthResponse, { status: "CHALLENGE_REQUIRED" }>;

export interface OAuthUnlinkInput {
  userId: string;
  identityId: string;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function base64Url(buffer: Uint8Array): string {
  return Buffer.from(buffer).toString("base64url");
}

/**
 * Universal OAuth 2.0 / OpenID Connect strategy. Providers are configuration,
 * not separate strategies.
 */
export class OAuthStrategy implements AuthStrategy {
  public readonly id = "oauth";
  public readonly type = "oauth";

  private context?: AuthStrategyContext;
  private providers = new Map<string, ResolvedOAuthProvider>();
  private fetchImpl: typeof fetch | undefined;

  constructor(private readonly config: ResolvedOAuthConfig) {}

  public get capabilities(): AuthStrategyCapabilities {
    return {
      login: this.config.enabled,
      registration: this.config.enabled,
      password: false,
      passwordReset: false,
      emailVerification: false,
      passwordless: this.config.enabled,
      accountLinking: this.config.enabled,
      oidc: true,
      pkce: true,
    };
  }

  public async initialize(context: AuthStrategyContext): Promise<void> {
    this.context = context;
    this.fetchImpl = this.config.fetch;
    this.providers.clear();
    for (const [id, providerConfig] of Object.entries(this.config.providers)) {
      this.providers.set(id, resolveOAuthProvider(id, providerConfig));
    }
  }

  public async dispose(): Promise<void> {
    this.context = undefined;
    this.providers.clear();
    this.fetchImpl = undefined;
  }

  private requireContext(): AuthStrategyContext {
    if (!this.context) {
      throw new Error(
        "[vepr:auth] OAuth strategy is not initialized. Enable it with withAuth({ strategies: { oauth: { enabled: true, providers: { ... } } } }).",
      );
    }
    if (!this.config.enabled) {
      throw AppError.BadRequest("OAuth strategy is disabled");
    }
    return this.context;
  }

  public getProvider(providerId: string): ResolvedOAuthProvider {
    const provider = this.providers.get(providerId);
    if (!provider) {
      throw AppError.BadRequest(`Unknown OAuth provider "${providerId}"`);
    }
    if (!provider.enabled) {
      throw AppError.BadRequest(`OAuth provider "${providerId}" is disabled`);
    }
    return provider;
  }

  public listProviders(): string[] {
    return Array.from(this.providers.values())
      .filter((provider) => provider.enabled)
      .map((provider) => provider.id);
  }

  public async begin(input: OAuthBeginInput): Promise<OAuthBeginResult> {
    const { services } = this.requireContext();
    if (!services.oauthStates) {
      throw new Error("[vepr:auth] OAuth state repository is not available");
    }
    const provider = this.getProvider(input.providerId);
    const redirectUri = input.redirectUri ?? provider.redirectUri;
    if (!redirectUri) {
      throw AppError.BadRequest(
        `OAuth provider "${provider.id}" requires a redirectUri`,
      );
    }

    const state = base64Url(randomBytes(32));
    const codeVerifier = base64Url(randomBytes(48));
    const nonce = provider.oidc ? base64Url(randomBytes(24)) : null;
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    const stateHash = sha256Hex(state);

    await runAuthFlow("oauth.begin", "before", {
      flow: "oauth.begin",
      strategyId: "oauth",
      providerId: provider.id,
      redirectUri,
      returnTo: input.returnTo,
      link: Boolean(input.linkUserId),
    });

    await services.oauthStates.create({
      id: randomUUID(),
      stateHash,
      providerId: provider.id,
      strategyId: this.id,
      codeVerifier: services.cipher.encrypt(codeVerifier),
      nonce,
      redirectUri,
      returnTo: input.returnTo ?? null,
      linkUserId: input.linkUserId ?? null,
      expiresAt,
    });

    const url = new URL(provider.authorizationEndpoint);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", provider.clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", provider.scopes.join(" "));
    url.searchParams.set("state", state);
    if (provider.pkce) {
      url.searchParams.set(
        "code_challenge",
        base64Url(createHash("sha256").update(codeVerifier).digest()),
      );
      url.searchParams.set("code_challenge_method", "S256");
    }
    if (provider.oidc && nonce) {
      url.searchParams.set("nonce", nonce);
    }
    for (const [key, value] of Object.entries(
      provider.authorizationParams ?? {},
    )) {
      url.searchParams.set(key, value);
    }

    const authorizationUrl = url.toString();

    await runAuthFlow("oauth.begin", "after", {
      flow: "oauth.begin",
      strategyId: "oauth",
      providerId: provider.id,
      redirectUri,
      returnTo: input.returnTo,
      link: Boolean(input.linkUserId),
      authorizationUrl,
    });

    return {
      authorizationUrl,
      state,
      providerId: provider.id,
      expiresAt,
    };
  }

  private async exchangeCode(
    provider: ResolvedOAuthProvider,
    code: string,
    redirectUri: string,
    codeVerifier: string,
    fetchImpl: typeof fetch,
  ): Promise<Record<string, any>> {
    const body = new URLSearchParams();
    body.set("grant_type", "authorization_code");
    body.set("code", code);
    body.set("redirect_uri", redirectUri);
    body.set("client_id", provider.clientId);
    body.set("client_secret", provider.clientSecret);
    if (provider.pkce) {
      body.set("code_verifier", codeVerifier);
    }

    const response = await fetchImpl(provider.tokenEndpoint, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: body.toString(),
    });
    const text = await response.text();
    let data: Record<string, any>;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = Object.fromEntries(new URLSearchParams(text));
    }
    if (!response.ok || data.error) {
      throw AppError.BadRequest(
        `OAuth token exchange failed${data.error ? `: ${data.error}` : ""}`,
      );
    }
    return data;
  }

  private async fetchJson(
    url: string,
    accessToken: string,
    fetchImpl: typeof fetch,
  ): Promise<any> {
    const response = await fetchImpl(url, {
      headers: {
        authorization: `Bearer ${accessToken}`,
        accept: "application/json",
        "user-agent": "vepr-auth",
      },
    });
    if (!response.ok) {
      throw AppError.BadRequest("Failed to fetch OAuth user profile");
    }
    return await response.json();
  }

  private async resolveProfile(
    provider: ResolvedOAuthProvider,
    tokenData: Record<string, any>,
    nonce: string | null,
    fetchImpl: typeof fetch,
  ): Promise<OAuthProfile> {
    let claims: Record<string, any> = {};
    let rawProfile: Record<string, any> = {};

    if (provider.oidc) {
      if (!tokenData.id_token) {
        throw AppError.BadRequest("OIDC provider did not return an ID token");
      }
      claims = await verifyIdToken({
        idToken: String(tokenData.id_token),
        provider,
        clientId: provider.clientId,
        nonce,
        fetchImpl,
      });
      rawProfile = { ...claims };
      if (provider.userInfoEndpoint && tokenData.access_token) {
        try {
          const userInfo = await this.fetchJson(
            provider.userInfoEndpoint,
            String(tokenData.access_token),
            fetchImpl,
          );
          rawProfile = { ...rawProfile, ...userInfo };
        } catch {
          // ID token claims are already verified and sufficient.
        }
      }
    } else {
      if (!tokenData.access_token) {
        throw AppError.BadRequest(
          "OAuth provider did not return an access token",
        );
      }
      if (!provider.userInfoEndpoint) {
        throw AppError.BadRequest(
          `OAuth provider "${provider.id}" is missing userInfoEndpoint`,
        );
      }
      rawProfile = await this.fetchJson(
        provider.userInfoEndpoint,
        String(tokenData.access_token),
        fetchImpl,
      );
      if (provider.id === "github" && !rawProfile.email) {
        try {
          const emails = await this.fetchJson(
            `${provider.userInfoEndpoint}/emails`,
            String(tokenData.access_token),
            fetchImpl,
          );
          if (Array.isArray(emails)) {
            const preferred =
              emails.find((entry: any) => entry.primary && entry.verified) ??
              emails.find((entry: any) => entry.verified) ??
              emails[0];
            if (preferred?.email) {
              rawProfile = { ...rawProfile, email: preferred.email };
            }
          }
        } catch {
          // Email remains missing and is handled below.
        }
      }
    }

    if (provider.mapProfile) {
      const mapped = await provider.mapProfile(rawProfile);
      return {
        providerUserId: String(mapped.providerUserId),
        email: mapped.email ? mapped.email.toLowerCase().trim() : null,
        name: mapped.name ? String(mapped.name) : null,
        image: mapped.image ? String(mapped.image) : null,
        emailVerified: mapped.emailVerified ?? true,
        raw: rawProfile,
      };
    }

    return mapDefaultOAuthProfile(provider.id, rawProfile);
  }

  public async callback(
    input: OAuthCallbackInput,
  ): Promise<OAuthCallbackResult> {
    const context = this.requireContext();
    const { services } = context;
    if (!services.oauthStates || !services.identities) {
      throw new Error("[vepr:auth] OAuth services are not available");
    }
    if (!input.state) {
      throw AppError.BadRequest("Missing OAuth state");
    }

    const stateHash = sha256Hex(input.state);
    const stateRecord = await services.oauthStates.findValidByHash(
      stateHash,
      new Date(),
    );
    if (!stateRecord) {
      throw AppError.BadRequest("Invalid or expired OAuth state");
    }
    const consumed = await services.oauthStates.consume(
      stateRecord.id,
      new Date(),
    );
    if (!consumed) {
      throw AppError.BadRequest("OAuth state has already been used");
    }
    if (input.providerId && input.providerId !== stateRecord.providerId) {
      throw AppError.BadRequest("OAuth provider mismatch");
    }
    if (input.redirectUri && input.redirectUri !== stateRecord.redirectUri) {
      throw AppError.BadRequest("OAuth redirectUri mismatch");
    }

    const provider = this.getProvider(stateRecord.providerId);

    await runAuthFlow("oauth.callback", "before", {
      flow: "oauth.callback",
      strategyId: "oauth",
      providerId: provider.id,
      returnTo: stateRecord.returnTo ?? undefined,
    });

    if (input.error) {
      return {
        status: "ERROR",
        message:
          input.errorDescription ??
          `OAuth authorization was cancelled (${input.error})`,
      };
    }
    if (!input.code) {
      throw AppError.BadRequest("Missing OAuth authorization code");
    }

    const fetchImpl = input.fetchImpl ?? this.fetchImpl ?? globalThis.fetch;
    if (!fetchImpl) {
      throw new Error("[vepr:auth] No fetch implementation available");
    }

    const codeVerifier = services.cipher.decryptToString(
      stateRecord.codeVerifier,
    );
    const tokenData = await this.exchangeCode(
      provider,
      input.code,
      stateRecord.redirectUri,
      codeVerifier,
      fetchImpl,
    );
    const profile = await this.resolveProfile(
      provider,
      tokenData,
      stateRecord.nonce,
      fetchImpl,
    );
    if (!profile.providerUserId) {
      throw AppError.BadRequest(
        "OAuth provider did not return a stable user identifier",
      );
    }

    const tx = await withAuthTransaction(async () => {
      const existingIdentity = await services.identities.findIdentity(
        "oauth",
        profile.providerUserId,
        provider.id,
      );

      let userId: string;
      let identity: AuthIdentity;
      let isNewUser = false;

      if (stateRecord.linkUserId) {
        const owner = await services.users.getUserById(stateRecord.linkUserId);
        if (!owner) {
          throw AppError.NotFound("User to link not found");
        }
        userId = owner.id;
        if (existingIdentity && existingIdentity.userId !== userId) {
          throw AppError.Conflict(
            "This identity is already linked to another account",
          );
        }
        await runAuthFlow("oauth.identity-link", "before", {
          flow: "oauth.identity-link",
          strategyId: "oauth",
          providerId: provider.id,
          userId,
          identityId: existingIdentity?.id,
        });
        identity = await services.identities.linkIdentity(userId, {
          strategyId: "oauth",
          providerId: provider.id,
          providerUserId: profile.providerUserId,
          metadata: { email: profile.email, name: profile.name },
        });
        await runAuthFlow("oauth.identity-link", "after", {
          flow: "oauth.identity-link",
          strategyId: "oauth",
          providerId: provider.id,
          userId,
          identityId: identity.id,
        });
      } else if (existingIdentity) {
        const user = await services.users.getUserById(existingIdentity.userId);
        if (!user) {
          throw AppError.BadRequest("Identity owner not found");
        }
        userId = user.id;
        identity = existingIdentity;
      } else {
        if (!profile.email) {
          throw AppError.BadRequest(
            "OAuth provider did not return an email address",
          );
        }
        const existingUser = await services.users.getUserFromEmail(
          profile.email.toLowerCase().trim(),
        );
        if (existingUser) {
          // Never link accounts implicitly by email. Linking is explicit.
          throw AppError.Conflict(
            "An account with this email already exists. Sign in and link this provider explicitly.",
          );
        }
        const user = await services.users.createOAuthUser(
          profile.email.toLowerCase().trim(),
          profile.name ?? profile.email.split("@")[0] ?? provider.id,
          profile.image ?? undefined,
        );
        identity = await services.identities.linkIdentity(user.id, {
          strategyId: "oauth",
          providerId: provider.id,
          providerUserId: profile.providerUserId,
          metadata: { email: profile.email, name: profile.name },
        });
        userId = user.id;
        isNewUser = true;
      }

      for (const validator of authValidators) {
        const interception = await validator(userId, { strategyId: "oauth" });
        if (interception) return interception as OAuthCallbackResult;
      }

      const user = await services.users.getUserById(userId);
      if (!user) {
        throw AppError.NotFound("User not found");
      }

      const sessionFlags: SessionFlags = {
        strategy: "oauth",
        provider: provider.id,
      };
      const sessionToken = await services.sessions.generateSessionToken();
      const session = await services.sessions.createSession(
        sessionToken,
        user.id,
        sessionFlags,
      );
      await services.sessions.setSessionTokenCookie(
        sessionToken,
        session.expiresAt,
      );

      const fullUser = await performFullUserAugmentation(user);

      await eventBus.publish("system:auth:login", {
        session,
        user: fullUser,
      });
      await eventBus.publish("system:auth:session-created", {
        session,
        user: fullUser,
      });

      await runAuthFlow("oauth.callback", "after", {
        flow: "oauth.callback",
        strategyId: "oauth",
        providerId: provider.id,
        providerUserId: profile.providerUserId,
        identityId: identity.id,
        userId: user.id,
        user: fullUser,
        session,
        isNewUser,
        returnTo: stateRecord.returnTo ?? undefined,
      });

      return {
        status: "SUCCESS",
        session: { ...session },
        user: { ...fullUser },
        token: sessionToken,
        identity,
        providerId: provider.id,
        returnTo: stateRecord.returnTo ?? undefined,
        isNewUser,
      } as OAuthCallbackResult;
    });

    if (tx.committed && context.container.has(AUTH_OUTBOX_SERVICE)) {
      const outbox =
        await context.container.resolve<AuthOutboxService>(AUTH_OUTBOX_SERVICE);
      await outbox.flushIfNotInTransaction();
    }

    return tx.value;
  }

  public async linkIdentity(
    input: OAuthBeginInput & { userId: string },
  ): Promise<OAuthBeginResult> {
    return await this.begin({ ...input, linkUserId: input.userId });
  }

  public async unlinkIdentity(input: OAuthUnlinkInput): Promise<void> {
    const { services } = this.requireContext();
    const identity = await services.identities.getIdentity(input.identityId);
    if (
      !identity ||
      identity.userId !== input.userId ||
      identity.strategyId !== "oauth"
    ) {
      throw AppError.NotFound("OAuth identity not found");
    }

    await runAuthFlow("oauth.identity-unlink", "before", {
      flow: "oauth.identity-unlink",
      strategyId: "oauth",
      providerId: identity.providerId,
      userId: input.userId,
      identityId: identity.id,
    });

    await services.identities.unlinkIdentity(input.userId, identity.id);

    await runAuthFlow("oauth.identity-unlink", "after", {
      flow: "oauth.identity-unlink",
      strategyId: "oauth",
      providerId: identity.providerId,
      userId: input.userId,
      identityId: identity.id,
    });
  }

  public async resolveIdentity(
    providerId: string,
    providerUserId: string,
  ): Promise<AuthIdentity | null> {
    const { services } = this.requireContext();
    return await services.identities.findIdentity(
      "oauth",
      providerUserId,
      providerId,
    );
  }
}
