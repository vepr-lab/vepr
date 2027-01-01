import { AppError } from "@vepr/core";
import type { OAuthProviderConfig } from "../../entities.js";

export interface ResolvedOAuthProvider {
  id: string;
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
  scopes: string[];
  issuer?: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  userInfoEndpoint?: string;
  jwksUri?: string;
  oidc: boolean;
  pkce: boolean;
  authorizationParams?: Record<string, string>;
  mapProfile?: OAuthProviderConfig["mapProfile"];
}

export interface OAuthProfile {
  providerUserId: string;
  email: string | null;
  name: string | null;
  image: string | null;
  emailVerified: boolean;
  raw: Record<string, any>;
}

export const BUILTIN_OAUTH_PROVIDERS: Record<
  string,
  Partial<OAuthProviderConfig> & {
    pkce?: boolean;
    oidc?: boolean;
  }
> = {
  google: {
    authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenEndpoint: "https://oauth2.googleapis.com/token",
    userInfoEndpoint: "https://openidconnect.googleapis.com/v1/userinfo",
    jwksUri: "https://www.googleapis.com/oauth2/v3/certs",
    issuer: "https://accounts.google.com",
    scopes: ["openid", "email", "profile"],
    oidc: true,
    pkce: true,
  },
  github: {
    authorizationEndpoint: "https://github.com/login/oauth/authorize",
    tokenEndpoint: "https://github.com/login/oauth/access_token",
    userInfoEndpoint: "https://api.github.com/user",
    scopes: ["read:user", "user:email"],
    oidc: false,
    pkce: true,
  },
  microsoft: {
    authorizationEndpoint:
      "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenEndpoint: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    userInfoEndpoint: "https://graph.microsoft.com/oidc/userinfo",
    jwksUri: "https://login.microsoftonline.com/common/discovery/v2.0/keys",
    issuer: "https://login.microsoftonline.com/common/v2.0",
    scopes: ["openid", "profile", "email", "User.Read"],
    oidc: true,
    pkce: true,
  },
  apple: {
    authorizationEndpoint: "https://appleid.apple.com/auth/authorize",
    tokenEndpoint: "https://appleid.apple.com/auth/token",
    jwksUri: "https://appleid.apple.com/auth/keys",
    issuer: "https://appleid.apple.com",
    scopes: ["email", "name"],
    oidc: true,
    pkce: true,
  },
};

const providerPkceDefaults: Record<string, boolean> = {
  google: true,
  github: true,
  microsoft: true,
  apple: true,
};

export function resolveOAuthProvider(
  id: string,
  config: OAuthProviderConfig,
): ResolvedOAuthProvider {
  if (!config?.clientId || !config?.clientSecret) {
    throw AppError.Validation(
      `OAuth provider "${id}" is missing clientId or clientSecret.`,
    );
  }

  const preset = BUILTIN_OAUTH_PROVIDERS[id] ?? {};
  const authorizationEndpoint =
    config.authorizationEndpoint ?? preset.authorizationEndpoint;
  const tokenEndpoint = config.tokenEndpoint ?? preset.tokenEndpoint;
  if (!authorizationEndpoint || !tokenEndpoint) {
    throw AppError.Validation(
      `OAuth provider "${id}" is missing authorizationEndpoint or tokenEndpoint.`,
    );
  }

  const issuer = config.issuer ?? preset.issuer;
  const jwksUri = config.jwksUri ?? preset.jwksUri;
  const oidc =
    config.oidc ?? preset.oidc ?? Boolean(issuer && jwksUri) ?? false;

  if (oidc && (!issuer || !jwksUri)) {
    throw AppError.Validation(
      `OIDC provider "${id}" requires issuer and jwksUri.`,
    );
  }

  return {
    id,
    enabled: config.enabled ?? true,
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    redirectUri: config.redirectUri,
    scopes: config.scopes ?? preset.scopes ?? ["openid", "email", "profile"],
    issuer,
    authorizationEndpoint,
    tokenEndpoint,
    userInfoEndpoint: config.userInfoEndpoint ?? preset.userInfoEndpoint,
    jwksUri,
    oidc,
    pkce: providerPkceDefaults[id] ?? true,
    authorizationParams: config.authorizationParams,
    mapProfile: config.mapProfile,
  };
}

export function mapDefaultOAuthProfile(
  providerId: string,
  raw: Record<string, any>,
): OAuthProfile {
  const providerUserId = String(
    raw.sub ?? raw.id ?? raw.oid ?? raw.user_id ?? raw.userId ?? "",
  );
  const emailRaw = raw.email ?? raw.mail ?? null;
  const email = emailRaw ? String(emailRaw).toLowerCase().trim() : null;
  const nameRaw =
    raw.name ??
    raw.login ??
    raw.username ??
    raw.preferred_username ??
    raw.given_name ??
    null;
  const name = nameRaw
    ? String(nameRaw)
    : email
      ? email.split("@")[0]
      : providerId;
  const imageRaw =
    raw.picture ?? raw.avatar_url ?? raw.avatarUrl ?? raw.image ?? null;
  const emailVerifiedRaw = raw.email_verified ?? raw.emailVerified;
  const emailVerified =
    providerId === "github"
      ? true
      : typeof emailVerifiedRaw === "boolean"
        ? emailVerifiedRaw
        : true;

  return {
    providerUserId,
    email,
    name,
    image: imageRaw ? String(imageRaw) : null,
    emailVerified,
    raw,
  };
}
