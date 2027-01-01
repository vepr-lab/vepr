import type { AuthUser, Session } from "../entities.js";

/**
 * Known auth flow identifiers. The type is open: custom strategies can
 * register their own identifiers as plain strings.
 */
export type KnownAuthFlow =
  | "credentials.login"
  | "credentials.register"
  | "credentials.password-reset"
  | "credentials.password-change"
  | "credentials.email-verification"
  | "oauth.begin"
  | "oauth.callback"
  | "oauth.identity-link"
  | "oauth.identity-unlink";

export type AuthFlowId = KnownAuthFlow | (string & {});

export interface BaseAuthFlowContext {
  flow: AuthFlowId;
  strategyId: string;
  metadata?: Record<string, unknown>;
}

export interface GenericAuthFlowContext extends BaseAuthFlowContext {
  userId?: string | null;
  user?: AuthUser | null;
  session?: Session | null;
  [key: string]: any;
}

export interface CredentialsLoginFlowContext extends BaseAuthFlowContext {
  flow: "credentials.login";
  strategyId: "credentials";
  email?: string;
  userId?: string;
  identityId?: string;
  user?: AuthUser | null;
  session?: Session | null;
}

export interface CredentialsRegisterFlowContext extends BaseAuthFlowContext {
  flow: "credentials.register";
  strategyId: "credentials";
  email?: string;
  userId?: string;
  identityId?: string;
  user?: AuthUser | null;
  session?: Session | null;
}

export interface CredentialsPasswordResetFlowContext
  extends BaseAuthFlowContext {
  flow: "credentials.password-reset";
  strategyId: "credentials";
  email?: string;
  userId?: string;
}

export interface CredentialsPasswordChangeFlowContext
  extends BaseAuthFlowContext {
  flow: "credentials.password-change";
  strategyId: "credentials";
  userId?: string;
  identityId?: string;
}

export interface CredentialsEmailVerificationFlowContext
  extends BaseAuthFlowContext {
  flow: "credentials.email-verification";
  strategyId: "credentials";
  email?: string;
  userId?: string;
}

export interface OAuthBeginFlowContext extends BaseAuthFlowContext {
  flow: "oauth.begin";
  strategyId: "oauth";
  providerId: string;
  redirectUri?: string;
  returnTo?: string;
  link?: boolean;
  authorizationUrl?: string;
}

export interface OAuthCallbackFlowContext extends BaseAuthFlowContext {
  flow: "oauth.callback";
  strategyId: "oauth";
  providerId: string;
  providerUserId?: string;
  identityId?: string;
  userId?: string;
  user?: AuthUser | null;
  session?: Session | null;
  isNewUser?: boolean;
  returnTo?: string;
}

export interface OAuthIdentityLinkFlowContext extends BaseAuthFlowContext {
  flow: "oauth.identity-link";
  strategyId: "oauth";
  providerId: string;
  userId?: string;
  identityId?: string;
}

export interface OAuthIdentityUnlinkFlowContext extends BaseAuthFlowContext {
  flow: "oauth.identity-unlink";
  strategyId: "oauth";
  providerId?: string | null;
  userId?: string;
  identityId?: string;
}

export interface AuthFlowContextMap {
  "credentials.login": CredentialsLoginFlowContext;
  "credentials.register": CredentialsRegisterFlowContext;
  "credentials.password-reset": CredentialsPasswordResetFlowContext;
  "credentials.password-change": CredentialsPasswordChangeFlowContext;
  "credentials.email-verification": CredentialsEmailVerificationFlowContext;
  "oauth.begin": OAuthBeginFlowContext;
  "oauth.callback": OAuthCallbackFlowContext;
  "oauth.identity-link": OAuthIdentityLinkFlowContext;
  "oauth.identity-unlink": OAuthIdentityUnlinkFlowContext;
}

export type AuthFlowContext<F extends AuthFlowId = AuthFlowId> =
  F extends keyof AuthFlowContextMap
    ? AuthFlowContextMap[F]
    : GenericAuthFlowContext;

export type AuthFlowStage = "before" | "after";

export interface AuthFlowExtension<F extends AuthFlowId = AuthFlowId> {
  readonly id: string;
  supports(flow: AuthFlowId): boolean;
  before?(context: AuthFlowContext<F>): Promise<void> | void;
  after?(context: AuthFlowContext<F>): Promise<void> | void;
}

/**
 * Helper that preserves the flow-specific context type in a declaration.
 */
export function defineAuthFlowExtension<F extends AuthFlowId>(
  extension: AuthFlowExtension<F>,
): AuthFlowExtension<F> {
  return extension;
}

const globalForFlows = globalThis as unknown as {
  __VEPR_AUTH_FLOW_EXTENSIONS__?: Map<string, AuthFlowExtension<any>>;
};

const flowExtensions: Map<
  string,
  AuthFlowExtension<any>
> = globalForFlows.__VEPR_AUTH_FLOW_EXTENSIONS__ ??
new Map<string, AuthFlowExtension<any>>();

globalForFlows.__VEPR_AUTH_FLOW_EXTENSIONS__ = flowExtensions;

function isExtension(value: unknown): value is AuthFlowExtension<any> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as AuthFlowExtension).id === "string" &&
    typeof (value as AuthFlowExtension).supports === "function"
  );
}

export function registerAuthFlowExtension(
  extension: AuthFlowExtension<any>,
): void;
export function registerAuthFlowExtension(
  id: string,
  extension: Omit<AuthFlowExtension<any>, "id"> & { id?: string },
): void;
export function registerAuthFlowExtension(
  idOrExtension: string | AuthFlowExtension<any>,
  maybeExtension?: Omit<AuthFlowExtension<any>, "id"> & { id?: string },
): void {
  let extension: AuthFlowExtension<any>;
  if (typeof idOrExtension === "string") {
    if (!maybeExtension) {
      throw new Error(
        `[AuthFlowExtensions] An extension must be provided when registering with ID "${idOrExtension}".`,
      );
    }
    extension = { ...maybeExtension, id: idOrExtension };
  } else {
    if (!isExtension(idOrExtension)) {
      throw new Error(
        "[AuthFlowExtensions] Extension must have a string id and a supports(flow) function.",
      );
    }
    extension = idOrExtension;
  }

  if (!extension.id) {
    throw new Error("[AuthFlowExtensions] Extension id must not be empty.");
  }
  flowExtensions.set(extension.id, extension);
}

export function unregisterAuthFlowExtension(id: string): boolean {
  return flowExtensions.delete(id);
}

export function clearAuthFlowExtensions(): void {
  flowExtensions.clear();
}

export function listAuthFlowExtensions(): AuthFlowExtension<any>[] {
  return Array.from(flowExtensions.values());
}

/**
 * Runs registered flow extensions for one stage in deterministic registration
 * order. Errors propagate and abort the flow (fail-closed).
 */
export async function runAuthFlow<F extends AuthFlowId>(
  flow: F,
  stage: AuthFlowStage,
  context: AuthFlowContext<F>,
): Promise<void> {
  const snapshot = Array.from(flowExtensions.values());
  for (const extension of snapshot) {
    if (!extension.supports(flow)) continue;
    const handler = stage === "before" ? extension.before : extension.after;
    if (!handler) continue;
    await handler(context);
  }
}

/** Alias for `runAuthFlow`. */
export const executeAuthFlow = runAuthFlow;
