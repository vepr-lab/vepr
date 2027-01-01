# `@vepr/auth`

Framework-independent authentication engine for Vepr with pluggable
strategies, shared sessions, identities, validators, augmenters and flow
extensions.

## Architecture

`@vepr/auth` has two layers:

1. **Authentication Engine** — shared infrastructure: `AuthUser`,
   `AuthIdentity`, `IdentityManager`, `SessionManager` (alias of
   `SessionService`), `AuthStrategyRegistry`, auth flow extensions, validators,
   identity/session augmenters, security requirements, events, errors and
   provider lifecycle.
2. **Authentication Strategies** — concrete ways to authenticate:
   `CredentialsStrategy` (`id: "credentials"`) and `OAuthStrategy`
   (`id: "oauth"`). Applications can register custom strategies without
   changing the package.

The engine never assumes a user has a password, an email login or an external
provider account. Strategy-specific secrets live on `AuthIdentity`, not on
`AuthUser`.

The package depends only on `@vepr/core` and `@vepr/orm`; it does not depend on
Next.js, Hono, React or any transport/UI framework.

### Key directories

| Directory | Responsibility |
| --- | --- |
| `src/auth.service.ts` | Credentials orchestration for backward compatibility (signIn, signUp, finalizeLogin, signOut) |
| `src/strategies/` | Strategy contracts, registry, `CredentialsStrategy`, `OAuthStrategy`, providers, OIDC verification, OAuth state repository |
| `src/identity/` | `AuthIdentity` contracts, `IdentityManager`, repository and ORM model |
| `src/sessions/` | Shared `SessionService` / `SessionManager` |
| `src/extensibility/` | `flows.ts` (Auth Flow Extensions), augmenters, validators, security requirements, routes |
| `src/users/`, `src/password-reset/`, `src/verification/` | User profile, password reset and email verification modules tied to credentials |
| `src/migrations/` | `0001_create_auth_tables`, `0002_create_auth_identities_and_oauth` |

### Package exports

| Subpath | Contents |
| --- | --- |
| `@vepr/auth` | All public types, services, facades, strategies, extensions, crypto and notification adapters, `AuthServiceProvider`, `withAuth` |
| `@vepr/auth/models` | ActiveRecord models (`User`, `Session`, `EmailVerification`, `PasswordResetSession`) |
| `@vepr/auth/migrations` | `authMigrations`, `runAuthMigrations()` |

## Configuration

```ts
import { Application } from "@vepr/core";
import { DatabaseServiceProvider } from "@vepr/orm";
import { AuthServiceProvider } from "@vepr/auth";

const app = Application.configure()
  .use(DatabaseServiceProvider)
  .withAuth({
    routes: { signIn: "/login", afterLogin: "/dashboard" },
    sessions: { enabled: true },
    strategies: {
      credentials: {
        enabled: true,
        registration: true,
        passwordReset: true,
        emailVerification: true,
      },
      oauth: {
        enabled: true,
        providers: {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            redirectUri: "https://app.example/auth/callback/google",
          },
          github: {
            clientId: process.env.GITHUB_CLIENT_ID!,
            clientSecret: process.env.GITHUB_CLIENT_SECRET!,
            redirectUri: "https://app.example/auth/callback/github",
          },
        },
      },
    },
  })
  .create();
```

Defaults preserve the previous behavior:

- `strategies.credentials.enabled = true` with `registration`,
  `passwordReset` and `emailVerification` enabled.
- `strategies.oauth.enabled = false`.
- `sessions.enabled = true`.
- `routes` fall back to `DEFAULT_AUTH_ROUTES`.
- `autoMigrate = true` when a database is connected.

Validation checks only active strategies. Enabling OAuth requires at least one
provider with `clientId` and `clientSecret`. Disabling credentials means the
`PASSWORD_HASHER` port is not registered or resolved at all.

Environment variables: `ENCRYPTION_KEY` (base64 16/24/32-byte key for
`SECRET_CIPHER`, used by recovery codes and OAuth state PKCE verifiers),
`AUTH_BCRYPT_ROUNDS`, `AUTH_PASSWORD_MIN_LENGTH`.

## Strategies

### Contract

```ts
type AuthStrategyId = string;

interface AuthStrategyCapabilities {
  [capability: string]: boolean | string[] | undefined;
}

interface AuthStrategy {
  readonly id: AuthStrategyId;
  readonly type: string;
  readonly capabilities: AuthStrategyCapabilities;
  initialize(context: AuthStrategyContext): Promise<void>;
  dispose?(): Promise<void>;
}
```

`AuthStrategyContext` gives a strategy the container, resolved auth config,
its own `strategyConfig`, and shared services: `users`, `sessions`,
`identities`, `tokens`, `cipher`, optional `hasher`, `notifications`,
`passwordReset`, `emailVerification`, `auth`, `cache`, `oauthStates`.

Strategies have specialized operational methods instead of one universal
`authenticate()`. `CredentialsStrategy` exposes `authenticate`, `register`,
`changePassword`, `requestPasswordReset`. `OAuthStrategy` exposes `begin`,
`callback`, `linkIdentity`, `unlinkIdentity`, `resolveIdentity`,
`listProviders`, `getProvider`.

### Registry

```ts
import {
  getAuthStrategyRegistry,
  registerAuthStrategy,
  unregisterAuthStrategy,
  clearAuthStrategies,
} from "@vepr/auth";

const registry = getAuthStrategyRegistry(); // global singleton
registry.register(strategy, { enabled: true }); // throws on duplicate ID
registry.register("custom", strategy);           // throws on ID mismatch
registry.unregister("custom");                   // disposes initialized strategy
registry.get("credentials");
registry.hasCapability("oauth", "accountLinking");
registry.isEnabled("oauth");
registry.isInitialized("oauth");
```

`initialize(context, { isEnabled, getStrategyConfig })` initializes strategies
in registration order. Only enabled strategies are initialized. `boot()`
records built-in strategies (`credentials`, `oauth`) with their enabled flag.
Disabled strategies remain registered but are not initialized. Duplicate IDs
throw. Initialization errors reject with `AuthStrategyInitError` and the
strategy stays uninitialized. `AuthServiceProvider.shutdown()` disposes
strategies.

### Credentials strategy

Optional strategy (`id: "credentials"`, `type: "credentials"`). Capabilities
reflect configuration: `login`, `registration`, `password`, `passwordReset`,
`emailVerification`, `passwordless: false`, `accountLinking: false`.

- Registration creates a user and a credentials identity whose `secret` is the
  password hash. `users.password` is kept as a legacy compatibility shadow.
- Login verifies the hash from the credentials identity (fallback to
  `users.password`), applies rate limiting, runs auth validators with
  `{ strategyId: "credentials" }`, creates a session through the shared
  `SessionService` and publishes `system:auth:login` and
  `system:auth:session-created`.
- `registration: false` makes `signUp` return an error and
  `CredentialsStrategy.register` throw.
- `passwordReset: false` / `emailVerification: false` disable the
  corresponding services with a forbidden error.
- `changePassword` verifies the current password, validates strength, runs
  `credentials.password-change` flow extensions and synchronizes the identity
  secret.
- Password reset and email verification belong to this strategy; OAuth-only
  apps do not need them.

### OAuth / OIDC strategy

`OAuthStrategy` (`id: "oauth"`, `type: "oauth"`) is one universal strategy for
all providers. OAuth 2.0 is used when OIDC is not configured; OIDC is preferred
when available.

Implemented security controls:

- Authorization Code Flow with PKCE (`S256`) by default.
- Random `state` stored only as SHA-256 hash in `auth_oauth_states`, single use
  with atomic consumption and 10-minute expiry.
- PKCE verifier encrypted with `SECRET_CIPHER`; nonce for OIDC.
- Token exchange error handling; cancelled authorization returns
  `{ status: "ERROR" }`.
- OIDC ID Token verification: JWKS signature (RS256/384/512, ES256/384/512),
  issuer, audience, authorized party, expiration with clock skew, nonce and
  subject. Profile claims are trusted only after verification.
- OAuth 2.0 providers (for example GitHub) fetch the profile with the access
  token; GitHub falls back to `/user/emails` when the public email is missing.
- Explicit account linking only. An existing account with the same email is
  never linked automatically; the callback throws a conflict asking the user
  to sign in and link explicitly.
- Unlinking refuses to remove the last identity.

Built-in provider presets: `google`, `github`, `microsoft`, `apple`. Any
provider can be defined with explicit endpoints:

```ts
strategies: {
  oauth: {
    enabled: true,
    providers: {
      // Built-in preset, only credentials and redirect URI.
      google: {
        clientId: "...",
        clientSecret: "...",
        redirectUri: "https://app.example/auth/callback/google",
      },
      // Custom OIDC provider.
      corp: {
        clientId: "...",
        clientSecret: "...",
        redirectUri: "https://app.example/auth/callback/corp",
        authorizationEndpoint: "https://sso.example/authorize",
        tokenEndpoint: "https://sso.example/token",
        userInfoEndpoint: "https://sso.example/userinfo",
        jwksUri: "https://sso.example/jwks",
        issuer: "https://sso.example",
        scopes: ["openid", "email", "profile"],
        oidc: true,
        mapProfile: (profile) => ({
          providerUserId: String(profile.id),
          email: profile.email,
          name: profile.displayName,
        }),
      },
    },
  },
}
```

Provider options: `enabled`, `clientId`, `clientSecret`, `redirectUri`,
`scopes`, `issuer`, `authorizationEndpoint`, `tokenEndpoint`,
`userInfoEndpoint`, `jwksUri`, `oidc`, `authorizationParams`, `mapProfile`.
`strategies.oauth.fetch` can inject a fetch implementation for tests or custom
runtimes.

Facade helpers: `beginOAuthLogin`, `handleOAuthCallback`,
`linkOAuthIdentity`, `unlinkOAuthIdentity`. For explicit account linking call
`beginOAuthLogin({ providerId, linkUserId, redirectUri })` while the user is
signed in.

## AuthUser and AuthIdentity

```ts
interface AuthUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
  emailVerifiedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date | null;
}

interface AuthIdentity {
  id: string;
  userId: string;
  strategyId: string;
  providerId: string | null;
  providerUserId: string;
  secret?: string | null; // credentials password hash
  metadata: Record<string, any>;
  createdAt?: Date;
  updatedAt?: Date | null;
}
```

A user can have many identities (credentials, Google, GitHub, passkeys in the
future). `IdentityManager` provides `createIdentity`, `getIdentity`,
`findIdentity`, `findUserByIdentity`, `listIdentities`, `linkIdentity`,
`unlinkIdentity`, `updateSecret`, `updateMetadata`. Linking is explicit and
conflict-safe; duplicate `(strategyId, providerId, providerUserId)` tuples are
rejected. Credentials identities use `providerId: null` and the lowercase email
as `providerUserId`.

## Session Manager

`SessionService` is the single owner of sessions and is also exported as
`SessionManager` (same class and container token). All strategies must create
sessions through it after successful authentication: generate token, hash and
store it, set the HTTP-only cookie, augment session and user, validate,
invalidate. Strategies never implement their own session system. Future
`@vepr/mfa` integration uses the same session, `AuthFlowExtensions`, strategy
registry and validators; no MFA code lives in `@vepr/auth`.

## Auth Flow Extensions

Extend the lifecycle of specific authentication operations without changing
strategy code.

```ts
import {
  registerAuthFlowExtension,
  unregisterAuthFlowExtension,
  defineAuthFlowExtension,
} from "@vepr/auth";

registerAuthFlowExtension({
  id: "audit-auth-flows",
  supports: (flow) => flow === "credentials.login" || flow === "oauth.callback",
  before: async (context) => {
    // Pre-authentication logic. Context never contains passwords or tokens.
  },
  after: async (context) => {
    // Post-authentication logic.
  },
});
```

Built-in flow IDs: `credentials.login`, `credentials.register`,
`credentials.password-reset`, `credentials.password-change`,
`credentials.email-verification`, `oauth.begin`, `oauth.callback`,
`oauth.identity-link`, `oauth.identity-unlink`. Custom strategies can use any
string identifier.

- Asynchronous, sequential, deterministic registration order.
- `supports(flow)` selects flows; non-matching extensions are not called.
- Typed contexts through `AuthFlowContext<"credentials.login">` or
  `defineAuthFlowExtension<"credentials.login">`; unknown flows receive
  `GenericAuthFlowContext`. Contexts include only safe fields such as `flow`,
  `strategyId`, `userId`, `email`, `providerId`, `identityId`, `session`,
  `user`, `isNewUser`, `returnTo` — never passwords, OTP codes, tokens or
  secrets.
- Errors in `before` or `after` propagate and abort the operation.
- `unregisterAuthFlowExtension(id)`, `listAuthFlowExtensions()`,
  `clearAuthFlowExtensions()`, `runAuthFlow(flow, stage, context)`.

## Extension System

The existing mechanisms keep their semantics:

- `registerIdentityAugmenter` / `unregisterIdentityAugmenter` — extend user
  data (for example RBAC roles). Async, registration order, errors propagate.
- `registerSessionAugmenter` / `unregisterSessionAugmenter` — extend session
  data independently of the strategy. Async, registration order.
- `registerAuthValidator` / `unregisterAuthValidator` — run after successful
  authentication before session creation; first returned `AuthResponse`
  intercepts the flow. Context now includes optional `{ strategyId }` for both
  credentials and OAuth.
- `registerPasswordResetValidator` / `unregisterPasswordResetValidator` and
  `registerEmailVerificationValidator` /
  `unregisterEmailVerificationValidator` — preserved for compatibility and
  tied to the credentials scope.
- `registerSecurityRequirement` / `unregisterSecurityRequirement`,
  `checkSecurity` — unchanged semantics; requirements are not middleware and
  run only where the application calls `checkSecurity`.

### Removed mechanism

`registerPasswordResetSessionAugmenter`,
`unregisterPasswordResetSessionAugmenter`, `augmentPasswordResetSession` and
`passwordResetSessionAugmenters` were removed. A password reset session is a
temporary credentials operation, not an authenticated session. Use Auth Flow
Extensions for `credentials.password-reset` instead.

## Migrations and compatibility

Migration `0001_create_auth_tables` is unchanged. Migration
`0002_create_auth_identities_and_oauth` adds:

- `auth_identities`: unique `(strategy_id, provider_id, provider_user_id)`,
  `secret` for strategy secrets, `metadata` JSON, FK to `users` with cascade.
- `auth_oauth_states`: hashed single-use state, encrypted PKCE verifier,
  nonce, redirect URI, optional return target and link user, expiry,
  consumption timestamp.

Data migration: every existing user with a non-empty `users.password` receives
a credentials identity (`provider_id = ""`, `provider_user_id = lower(email)`,
`secret = users.password`). Users without a password receive no credentials
identity. Existing user IDs, sessions, `reset_sessions` and
`verification_requests` are preserved. `users.password` remains as a
compatibility shadow during migration; authentication reads the identity with
fallback to the legacy column.

Backward compatibility:

- `AuthService`, `UserService`, `SessionService`, facades, models, tokens,
  events and default routes keep working.
- `withAuth({ routes })` without `strategies` behaves as before (credentials
  enabled).
- Default config does not require OAuth.

Breaking changes:

- The password reset session augmenter API is removed (see above).
- `registerAuthValidator` handlers receive a second optional argument; existing
  one-argument handlers still work.

## Usage examples

### Credentials only

```ts
Application.configure()
  .use(DatabaseServiceProvider)
  .withAuth({
    strategies: {
      credentials: {
        enabled: true,
        registration: true,
        passwordReset: true,
        emailVerification: true,
      },
      oauth: { enabled: false },
    },
  });
```

Use `AuthService.signIn` / `signUp` / `signOut` and `getCurrentSession()` as
before.

### OAuth only (for example Google)

```ts
Application.configure()
  .use(DatabaseServiceProvider)
  .withAuth({
    strategies: {
      credentials: { enabled: false },
      oauth: {
        enabled: true,
        providers: {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            redirectUri: "https://app.example/auth/callback/google",
          },
        },
      },
    },
  });
```

```ts
// Start: return or redirect the user to the provider.
const { authorizationUrl, state } = await beginOAuthLogin({
  providerId: "google",
  returnTo: "/dashboard",
});

// Callback route: verify state, exchange code and create the shared session.
const result = await handleOAuthCallback({
  state: searchParams.get("state") ?? "",
  code: searchParams.get("code") ?? undefined,
  error: searchParams.get("error") ?? undefined,
});
if (result.status === "SUCCESS") {
  // Session cookie is already set by SessionService.
}
```

No password hasher, password reset or email verification configuration is
required.

### Credentials + OAuth with explicit linking

```ts
// User is already signed in with credentials.
const { authorizationUrl } = await beginOAuthLogin({
  providerId: "google",
  linkUserId: currentUser.id,
  redirectUri: "https://app.example/auth/link/callback",
});
```

### Custom strategy

```ts
import {
  registerAuthStrategy,
  type AuthStrategy,
  type AuthStrategyContext,
} from "@vepr/auth";

const apiKeyStrategy: AuthStrategy = {
  id: "api-key",
  type: "api-key",
  capabilities: { login: true, password: false },
  async initialize(context: AuthStrategyContext) {
    this.context = context;
  },
  async dispose() {
    this.context = undefined;
  },
  context: undefined as AuthStrategyContext | undefined,
};

registerAuthStrategy(apiKeyStrategy);

Application.configure()
  .use(DatabaseServiceProvider)
  .withAuth({
    strategies: {
      credentials: { enabled: false },
      "api-key": { enabled: true },
    },
  });
```

Register custom strategies before `app.bootstrap()` / provider `boot()`.

### Custom Auth Flow Extension

```ts
import { defineAuthFlowExtension, registerAuthFlowExtension } from "@vepr/auth";

const extension = defineAuthFlowExtension<"credentials.login">({
  id: "audit:login",
  supports: (flow) => flow === "credentials.login",
  before: async (context) => {
    await audit.log("login-attempt", { email: context.email });
  },
  after: async (context) => {
    await audit.log("login-success", { userId: context.userId });
  },
});

registerAuthFlowExtension(extension);
// Later: unregisterAuthFlowExtension("audit:login");
```

## Background processing (JobQueue)

`@vepr/auth` uses the `@vepr/core` `JOB_QUEUE` (`IJobQueue`) as its standard background
processing mechanism. Critical authentication work (password verification, OAuth/OIDC
callback validation, signature and token verification, session validation and
creation, session revocation, identity writes, validators, security requirements,
authorization decisions) always runs synchronously in the request. Notifications,
security alerts and maintenance run as jobs.

### Architecture

```
Auth request ──▶ Domain change + encrypted auth_notifications row
                   + auth_outbox row (same ORM transaction)
                           │ commit
                           ▼
                   AuthOutboxService.flushPending()
                           │ queue.enqueue(jobName, payload, options)
                           ▼
                 @vepr/core JobQueue (Memory or Database/Redis)
                           │
            worker process (vepr queue:work / QueueServiceProvider)
                           ▼
                 Auth job handler ──▶ domain service / @vepr/mail
```

- Job payloads contain only identifiers (`{ notificationId }`).
- Notification data that the worker needs (verification codes, reset codes,
  recovery codes) is stored encrypted with `SECRET_CIPHER` in `auth_notifications`.
- `AuthService.signUp()` and `OAuthStrategy.callback()` wrap their writes in an ORM
  transaction. Outbox rows are written in that transaction, so a rollback removes
  them with the domain change. After commit the outbox flushes immediately.
- The outbox is **not** a second queue. It only guarantees that committed work reaches
  the existing JobQueue and stays retryable after a crash or dispatch failure.

### Auth Jobs

| Job name | Payload | Purpose | Idempotency / retry |
| --- | --- | --- | --- |
| `auth.notification.send` | `{ notificationId }` | Delivers one queued notification through the mailer or custom notification service. | Notification is claimed atomically and skipped when already `sent`; transport errors return it to `pending` and are retried by the queue. |
| `auth.sessions.cleanup` | `{}` | Deletes sessions past `expires_at`. | Repeated deletes are safe; guarded by the `sessions-cleanup` lock. |
| `auth.tokens.cleanup` | `{}` | Deletes expired verification requests, password reset sessions, OAuth states and old notifications. | Repeated deletes are safe; guarded by the `tokens-cleanup` lock. |
| `auth.maintenance.run` | `{ scheduledFor? }` | Runs outbox recovery plus session and token cleanup, then advances the maintenance schedule. | Guarded by the `maintenance` lock; a slot can only be completed once. |
| `auth.outbox.dispatch` | `{ outboxId? }` | Flushes pending outbox rows into the JobQueue. | Safe to run repeatedly; rows are claimed with `claimed_until`. |

Template/domain rules are unchanged: cleanup never replaces TTL checks. Sessions,
verification tokens, reset sessions and OAuth states are still validated on every use.

### Handler registration and worker processes

`AuthServiceProvider.register()` starts handler registration and `boot()` awaits it,
so the app context and standalone worker processes both register handlers.
`registerAuthJobHandlers(queue, runtime)` is idempotent per queue instance
(`WeakMap`), so calling `boot()` again does not double-register.

Workers use the existing infrastructure. Do not start custom workers in auth:

```ts
// HTTP process: no worker required, handlers are registered for in-process workers
// if QueueServiceProvider.worker.enabled is used.

// Separate worker process:
// VEPR_CLI=1 bun vepr queue:work
// or use the DatabaseJobQueue / Redis job queue configured in the application.
```

Run `bun run build:packages` and let the application start its normal
`QueueServiceProvider` (or `vepr queue:work`). The auth provider only registers
handlers; it never polls or schedules workers itself.

### Configuration

All settings are optional. Defaults enable background notifications, outbox and
hourly maintenance:

```ts
withAuth({
  background: {
    enabled: true, // false disables outbox/job handlers/maintenance and keeps direct notifications
    outbox: {
      batchSize: 50,
      lockTimeoutMs: 60_000,
      retryDelayMs: 5_000,
      maxRetryDelayMs: 60_000,
    },
    jobs: {
      notification: { maxRetries: 3, backoffMs: 30_000, delayMs: 0 },
      maintenance: { maxRetries: 1, backoffMs: 60_000, delayMs: 0 },
      outboxDispatch: { maxRetries: 1, backoffMs: 60_000, delayMs: 0 },
    },
    maintenance: {
      enabled: true,
      intervalMs: 3_600_000,
      sessionsCleanup: true,
      tokensCleanup: true,
      lockTimeoutMs: 300_000,
      notificationRetentionDays: 7,
    },
  },
  notifications: {
    enabled: true,
    securityAlerts: true,
    newLoginAlerts: true,
    loginAlertWindowSeconds: 900,
    suspiciousLoginWindowSeconds: 900,
    locale: "en",
    retentionDays: 7,
    // Override the subject/text/html for any notification kind:
    // templates: { password_changed: () => ({ subject: "...", text: "..." }) },
  },
});
```

The `maxRetries`, `backoffMs` and `delayMs` values are passed to the JobQueue's
`enqueue()` options. `@vepr/core` does not expose job concurrency controls, so no
concurrency configuration is added. `background.enabled: false` is the supported
opt-out: existing synchronous `AuthNotificationService` behavior is used.

### Notifications

`DefaultAuthNotificationService` keeps its existing public methods
(`sendVerificationEmail`, `sendPasswordReset`, `sendRecoveryCode`, `send2FACode`).
When the provider wires the queue port, these methods enqueue a notification and
return without waiting for the mailer. Direct construction (for example in tests)
without a queue keeps the old synchronous delivery and event publishing.

`AuthNotificationEventSubscriber` listens to existing auth domain events on the
core Event Bus and queues notifications:

| Domain event | Notification kind | Notes |
| --- | --- | --- |
| `system:auth:user-created` | `account_registered` | Deduplicated per user. |
| `system:auth:login` | `new_login` | Deduplicated per user and `loginAlertWindowSeconds`. |
| `system:auth:suspicious-login` | `suspicious_login` | Existing users only; deduplicated per window. |
| `system:auth:password-changed` | `password_changed` | Disabled by `securityAlerts: false`. |
| `system:auth:email-changed` | `email_changed` | Disabled by `securityAlerts: false`. |
| `system:auth:email-verified` | `email_verified` | Deduplicated per user and email. |
| `system:auth:identity-linked` | `identity_linked` | OAuth/custom identities only. |
| `system:auth:identity-unlinked` | `identity_unlinked` | OAuth/custom identities only. |
| `system:auth:session-revoked` | `session_revoked` | Scopes: `single`, `all`, `others`. |

Invalid login attempts do not emit `suspicious-login` by themselves; callers emit that
event only after applying their own abuse checks. The subscriber adds dedupe windows
(`dedupe_key` unique in `auth_notifications`). Notification delivery failures are
retryable; invalid job payloads end without retry (logged, not dead-lettered).

Custom notification service implementations can keep the old interface
(`sendVerificationEmail`, `sendPasswordReset`, `sendRecoveryCode`, optional
`send2FACode`) or implement `deliverNotification` for full control and
`enqueueNotification` if they want to drive the queue.

### Maintenance and scheduling

`AuthMaintenanceService` implements cleanup; `AuthMaintenanceScheduler` claims a
single schedule slot in `auth_maintenance_state` and records a delayed
`auth.maintenance.run` job through the outbox. This provides multi-instance safety
without adding a scheduler to `@vepr/core`. `boot()` recovers pending outbox rows and
starts/continues the schedule. Locks expire after `lockTimeoutMs`, so a crashed
worker does not block maintenance forever. Manual cleanup jobs can be enqueued at
any time and use their own task locks.

### Reliability, retry and idempotency

- Delivery guarantees are at-least-once, not exactly-once.
- Outbox rows are unique by `dedupe_key`; dispatch claims rows with `claimed_until`
  and marks `dispatched_at` only after `queue.enqueue()` succeeds. Failed rows back
  off and remain available for the maintenance/outbox job.
- Notification rows are unique by `dedupe_key`, claimed atomically, and marked
  `sent` only after delivery. A duplicate job for a sent notification is a no-op.
- A retry never creates a new verification/reset token: the encrypted notification
  row contains the already-created code; retrying only retries transport delivery.
- Maintenance jobs are safe to retry; the schedule slot advances only after a
  successful run, and `completeSlot()` updates exactly one matching row.

### Extending with your own jobs (and future `@vepr/mfa`)

Auth exposes the same JobQueue for other packages. Register your handlers in your
owner provider and enqueue through `JOB_QUEUE`; do not add MFA logic to auth:

```ts
import { JOB_QUEUE, type IJobQueue } from "@vepr/core";
import { AUTH_JOBS, AUTH_OUTBOX_SERVICE, type AuthOutboxService } from "@vepr/auth";

// In a future @vepr/mfa provider:
queue.registerHandler("mfa.challenge.cleanup", async (payload) => {
  // MFA-owned cleanup logic
});

// Or use auth's transactional outbox pattern for reliable dispatch:
const outbox = await container.resolve<AuthOutboxService>(AUTH_OUTBOX_SERVICE);
await outbox.enqueue("mfa.security-alert.process", { alertId }, { maxRetries: 3 });
```

Jobs owned by another package use their own namespace and must not depend on auth
internals. `@vepr/mfa` should depend on `@vepr/auth` (or share only `@vepr/core`
tokens) without introducing a circular import.

## Public API overview

- **Services and tokens**: `AuthService`, `UserService`, `SessionService`,
  `SessionManager`, `PasswordResetService`, `EmailVerificationService`,
  `IdentityManager`, `IDENTITY_MANAGER`, `IDENTITY_REPOSITORY`,
  `OAUTH_STATE_REPOSITORY`.
- **Strategies**: `CredentialsStrategy`, `OAuthStrategy`,
  `AuthStrategyRegistry`, `authStrategyRegistry`, `getAuthStrategyRegistry`,
  `registerAuthStrategy`, `unregisterAuthStrategy`, `clearAuthStrategies`,
  `resolveAuthConfig`, `resolveOAuthProvider`, `verifyIdToken`,
  `BUILTIN_OAUTH_PROVIDERS`.
- **OAuth facades**: `beginOAuthLogin`, `handleOAuthCallback`,
  `linkOAuthIdentity`, `unlinkOAuthIdentity`.
- **Flows**: `registerAuthFlowExtension`, `unregisterAuthFlowExtension`,
  `defineAuthFlowExtension`, `listAuthFlowExtensions`,
  `clearAuthFlowExtensions`, `runAuthFlow`.
- **Extension System**: `registerIdentityAugmenter`,
  `registerSessionAugmenter`, `registerAuthValidator`,
  `registerPasswordResetValidator`,
  `registerEmailVerificationValidator`, `registerSecurityRequirement`,
  `checkSecurity`, `performFullUserAugmentation`, `augmentSession`.
- **Crypto/notifications**: `BcryptPasswordHasher`, `AesSecretCipher`,
  `OsloTokenGenerator`, `hashPassword`, `verifyPasswordHash`,
  `verifyPasswordStrength`, `DefaultAuthNotificationService`.
- **Events**: unchanged (`system:auth:login`, `system:auth:session-created`,
  `system:auth:signup`, `system:auth:register`, `system:auth:user-created`,
  `system:auth:signed-out`, password reset/verification/2FA events).

See `packages/auth/ARCHITECTURE.md` for the full audit and design record.
