# `@vepr/auth`

Authentication, session management, password reset, email verification, and cryptographic adapters for Vepr.

## Overview

`@vepr/auth` provides a Clean Architecture authentication layer for Vepr applications. It separates pure domain entities and validation policies from application services, port contracts, and ActiveRecord persistence adapters backed by `@vepr/orm`. It also exposes an extensibility registry so modular packages (such as `@vepr/rbac` or two-factor authentication modules) can augment user identities, augment sessions, intercept login flows, and enforce security requirements.

### Key features

- **Email and password authentication**: Sign-in, sign-up, and sign-out flows with timing-attack-safe password verification and rate limiting (using `@vepr/core`'s `CACHE_PROVIDER`, or an in-memory fallback).
- **Session management**: Cryptographically random base32 session tokens hashed with SHA-256 (`@oslojs/crypto`) before database storage, HTTP-only cookie handling, `Bearer` token support, and multi-session management (`getUserSessions`, `invalidateOtherSessions`).
- **Password reset and email verification**: One-time 6-character base32 OTP flows with 15-minute expiration, 5-attempt lockout on password reset, and dummy reset sessions to prevent user enumeration.
- **Cryptographic adapters**: Bcrypt password hashing, AES-GCM secret-at-rest encryption for recovery codes, and Oslo-based token generation.
- **Modular extensibility**: Keyed and anonymous callback registries for identity augmentation, session augmentation, login/reset/verification validators, and route-aware security requirements.
- **Framework integration**: `AuthServiceProvider` and `ApplicationBuilder.withAuth()` for IoC container registration, automatic migrations, route rewrites, and `handleAuthMe` for HTTP route handlers.

## Installation and peer dependencies

Install `@vepr/auth` along with its required workspace peers:

```bash
bun add @vepr/auth @vepr/core @vepr/orm
```

### Dependencies and optional peers

| Package | Relationship | Purpose |
| --- | --- | --- |
| `@vepr/core` | Dependency (`1.0.0`) | IoC container, `ServiceProvider`, `ApplicationBuilder`, `eventBus`, `COOKIE_STORE`, `REQUEST_CONTEXT`, `CACHE_PROVIDER` |
| `@vepr/orm` | Dependency (`1.0.0`) | ActiveRecord models (`Model`, `MorphMap`), schema migrations (`runMigrations`) |
| `@oslojs/binary`, `@oslojs/crypto`, `@oslojs/encoding` | Dependencies | SHA-256 token hashing, base32 encoding, base64 key decoding, binary buffer utilities |
| `bcryptjs` | Dependency (`^3.0.3`) | Bcrypt password hashing and verification |
| `date-fns` | Dependency (`^4.4.0`) | Expiration timestamp calculations |

## Package exports

`@vepr/auth` defines three entry points in `package.json`:

| Subpath | Source | Contents |
| --- | --- | --- |
| `@vepr/auth` | `src/index.ts` | Domain types and policies, application services, facades, ports, extensibility registries, crypto/notification/repository adapters, `isSystemInstalled`, `AuthServiceProvider`, and `withAuth` |
| `@vepr/auth/models` | `src/models/index.ts` | ActiveRecord models (`User`, `Session`, `EmailVerification`, `PasswordResetSession`) and attribute interfaces |
| `@vepr/auth/migrations` | `src/migrations/index.ts` | `authMigrations` array and `runAuthMigrations()` helper |

## Architecture

`@vepr/auth` follows a layered Clean Architecture / Domain-Driven Design structure:

| Layer | Directory | Responsibility |
| --- | --- | --- |
| **Core & Policies** | `src/` | Core types (`entities.ts`), validation policies (`policies.ts`), `AuthService` (`auth.service.ts`), IoC tokens (`tokens.ts`), and `isSystemInstalled()` (`setup.ts`) |
| **Feature Modules** | `src/users/`, `src/sessions/`, `src/password-reset/`, `src/verification/` | Feature-grouped models, ports, ActiveRecord repositories, services, and facades |
| **Crypto & Notifications** | `src/crypto/`, `src/notifications/` | Oslo/Bcrypt/AES-GCM crypto adapters and default mailer/event notification service |
| **Extensibility & Migrations** | `src/extensibility/`, `src/migrations/`, `src/models/` | Modular callback registries, schema migrations, and `./models` barrel |
| **Composition and Providers** | `src/providers/`, `src/composition.ts` | `AuthServiceProvider` and `ApplicationBuilder.prototype.withAuth` augmentation |

## Configuration and provider registration

### Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `ENCRYPTION_KEY` | Yes (when encrypting/decrypting recovery codes) | - | Base64-encoded 16, 24, or 32-byte key used for `aes-128-gcm`, `aes-192-gcm`, or `aes-256-gcm`. Generate one with `openssl rand -base64 16`. |
| `AUTH_BCRYPT_ROUNDS` | No | `10` | Bcrypt work factor (clamped to valid range `4`–`31`). Read from `ConfigService` in `AuthServiceProvider` or `process.env.AUTH_BCRYPT_ROUNDS` in `BcryptPasswordHasher`. |
| `AUTH_PASSWORD_MIN_LENGTH` | No | `8` | Minimum password length validated by `BcryptPasswordHasher.validateStrength()` (must be `>= 1`). |

### Registering with `ApplicationBuilder`

`@vepr/auth` augments `@vepr/core`'s `ApplicationBuilder` with `.withAuth(config?)`:

```ts
import { ApplicationBuilder } from "@vepr/core";
import "@vepr/auth";

const app = new ApplicationBuilder()
  .withAuth({
    autoMigrate: true,
    routes: {
      signIn: "/login",
      afterLogin: "/dashboard",
    },
  });

await app.boot();
```

You can also register `AuthServiceProvider` directly on a container:

```ts
import { Container } from "@vepr/core";
import { AuthServiceProvider } from "@vepr/auth";

const container = new Container();
const provider = new AuthServiceProvider(container, {
  autoMigrate: true,
  routes: { signIn: "/signin" },
});

provider.register();
await provider.boot();
```

### `AuthConfig` and `DEFAULT_AUTH_ROUTES`

```ts
export interface AuthConfig {
  routes?: Partial<AuthRoutesConfig>;
  autoMigrate?: boolean; // Defaults to true when database connection is initialized
}

export const DEFAULT_AUTH_ROUTES: AuthRoutesConfig = {
  signIn: "/signin",
  signUp: "/signup",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  verifyEmail: "/verify-email",
  afterLogin: "/",
  afterLogout: "/signin",
};
```

During `AuthServiceProvider.boot()`:
1. If `autoMigrate` is not `false` and `isDatabaseInitialized()` is `true`, `runAuthMigrations()` runs.
2. `isSystemInstalled()` checks if at least one user exists (publishing `"system:not-installed"` if none exist or the table is missing).
3. Resolved services (`user`, `session`, `passwordReset`, `emailVerification`, `auth`, `passwordHasher`, and `routes`) are bound into the global auth context via `bindAuthContext()`.
4. If `ROUTER_SERVICE` is registered in the container, custom route overrides that differ from `DEFAULT_AUTH_ROUTES` are registered as rewrites.

### Optional `@vepr/rbac` integration

When `@vepr/rbac` is also registered in the application, `RbacServiceProvider.boot()` automatically:
- Subscribes to `"system:auth:user-created"` to assign the default role (`"user"` by default) to newly created users.
- Calls `registerIdentityAugmenter("vepr:rbac", ...)` so every `FullUser` returned by `SessionService.validateSessionToken()`, `AuthService.signIn()`, `AuthService.signUp()`, and `AuthService.finalizeLogin()` includes `roles: string[]` and `permissions: string[]`.

## Database migrations and models

### Migrations (`@vepr/auth/migrations`)

`0001_create_auth_tables` creates four tables:

| Table | Columns | Notes |
| --- | --- | --- |
| `users` | `id` (PK), `email` (unique), `name`, `password` (nullable), `image` (nullable), `recovery_code` (`bytea`, not null), `email_verified_at` (nullable), `created_at`, `updated_at` | Stores user credentials and AES-GCM encrypted recovery codes |
| `sessions` | `id` (PK), `user_id` (FK -> `users.id`, cascade delete), `metadata` (`json`), `expires_at`, `created_at`, `updated_at` | `id` stores the SHA-256 hex digest of the session token |
| `verification_requests` | `id` (PK), `email`, `code`, `user_id` (FK -> `users.id`, cascade delete), `expires_at`, `created_at`, `updated_at` | Stores email verification OTP requests |
| `reset_sessions` | `id` (PK), `email`, `code`, `email_verified` (default `false`), `user_id` (FK -> `users.id`, cascade delete), `expires_at`, `created_at`, `updated_at` | Stores password reset OTP sessions |

Run migrations manually when `autoMigrate` is disabled:

```ts
import { runAuthMigrations } from "@vepr/auth/migrations";

await runAuthMigrations();
```

### ActiveRecord models (`@vepr/auth/models`)

- **`User`**: Table `users`, `morphAlias = "user"` (registered in `MorphMap`), `hidden = ["password", "recovery_code"]`, datetime casts on `emailVerifiedAt`, `createdAt`, `updatedAt`, and `sessions()` `hasMany(Session, "user_id")` relation.
- **`Session`**: Table `sessions`, casts `metadata` as `json` and timestamps as `datetime`, `user()` `belongsTo(User, ...)` relation.
- **`EmailVerification`**: Table `verification_requests`, datetime casts, `user()` `belongsTo(User, "user_id")` relation.
- **`PasswordResetSession`**: Table `reset_sessions`, boolean casts on `emailVerified`/`email_verified`, datetime casts, `user()` `belongsTo(User, "user_id")` relation.

## API reference

### Domain entities and validation policies

- **Types**: `UserRole`, `UserPermission`, `User`, `Session`, `PasswordResetSession`, `FullUser`, `AuthSession`, `SessionFlags`, `UserSession`, `AuthResponse`, `PasswordResetAuthSession`, `LoginInput`, `RegisterInput`, `AuthRoutesConfig`, `AuthConfig`, `AuthEventPayloads`.
- **Policies**:
  - `isValidEmail(email: string): boolean` - checks non-empty string under 256 characters matching email format.
  - `isValidUsername(username: string): boolean` - checks trimmed string with length `> 3` and `< 32`.
  - `validateLoginInput(data: LoginInput)` - validates email format and password length `>= 8`, returning `{ valid: true }` or `{ valid: false; message: string }`.
  - `validateRegisterInput(data: RegisterInput)` - validates `username.length >= 3`, valid email, `password.length >= 8`, and `terms === true`.

### Application services

#### `AuthService`

- `signIn(data: LoginInput): Promise<AuthResponse>` - validates input, enforces rate limits (`5` failed attempts per 15 minutes per email and per IP), verifies password (running a dummy bcrypt comparison when the user does not exist), runs `authValidators`, creates a 7-day session, sets the `session` HTTP-only cookie, augments the user, and publishes `"system:auth:login"` and `"system:auth:session-created"`.
- `signUp(data: RegisterInput): Promise<AuthResponse>` - validates input, checks email uniqueness, creates user, creates session and cookie, creates an email verification request, augments the user, and publishes `"system:auth:signup"`, `"system:auth:register"`, and `"system:auth:session-created"`.
- `finalizeLogin(userId: string, flags?: SessionFlags): Promise<AuthResponse>` - creates a session with custom flags after multi-factor or interception challenges and publishes `"system:auth:session-created"`.
- `signOut(): Promise<void>` - delegates to `SessionService.sessionSignOut()`.

#### `UserService`

- `verifyUsernameInput(username: string): Promise<boolean>`
- `isEmailAvailable(email: string): Promise<boolean>`
- `createUser(email: string, username: string, password: string): Promise<User>` - hashes password, generates and encrypts recovery code, publishes `"system:auth:user-created"`, and sends recovery code via `IAuthNotificationService`.
- `createOAuthUser(email: string, name: string, image?: string): Promise<User>` - creates user with `emailVerifiedAt = new Date()` and encrypted recovery code, and publishes `"system:auth:user-created"`.
- `getUserById(userId: string): Promise<User | null>`
- `getUserFromEmail(email: string): Promise<User | null>`
- `getUserRecoveryCode(userId: string): Promise<string>` - throws `AppError.BadRequest` if missing.
- `resetUserRecoveryCode(userId: string): Promise<string>` - throws `AppError.BadRequest` if user not found; generates, encrypts, persists, and emails a new recovery code.
- `updateUserPassword(userId: string, password: string): Promise<void>`
- `updateUserName(userId: string, name: string): Promise<void>`
- `updateUserAvatar(userId: string, image: string): Promise<void>`
- `updateUserEmailAndSetEmailAsVerified(userId: string, email: string): Promise<void>`
- `setUserAsEmailVerifiedIfEmailMatches(userId: string, email: string): Promise<boolean>`
- `getUserPasswordHash(userId: string): Promise<string | null>` - throws `AppError.BadRequest` if user not found.

#### `SessionService`

- `getIPAddress(): Promise<string | null>` - checks `cf-connecting-ip`, `x-real-ip`, `x-client-ip`, and `x-forwarded-for` headers using `node:net`'s `isIP`.
- `validateSessionToken(token: string): Promise<AuthSession>` - hashes token, loads session with user, strips `password`, `recovery_code`, and `recoveryCode`, checks expiration (removing expired sessions), restores `metadata` flags, and runs user and session augmenters.
- `getCurrentSession(): Promise<AuthSession>` - extracts a `Bearer` token from the `Authorization` header or falls back to the `session` cookie.
- `createSession(token: string, userId: string, flags: SessionFlags): Promise<Session>` - creates a 7-day session with hashed token ID.
- `generateSessionToken(): Promise<string>`
- `setSessionTokenCookie(token: string, expiresAt: Date): Promise<void>`
- `deleteSessionTokenCookie(): Promise<void>`
- `updateSessionMetadata(flags: SessionFlags): Promise<void>`
- `invalidateSession(sessionId: string): Promise<void>`
- `invalidateUserSessions(userId: string): Promise<void>`
- `getUserSessions(userId: string, currentSessionId: string): Promise<UserSession[]>`
- `invalidateOtherSessions(userId: string, currentSessionId: string): Promise<void>`
- `sessionSignOut(): Promise<void>` - invalidates current session, deletes cookie, publishes `"system:auth:signed-out"`, and redirects to `routes.signIn`.

#### `PasswordResetService`

- `createPasswordResetSession(token: string, userId: string, email: string): Promise<PasswordResetSession>` - creates a 15-minute reset session with a 6-character OTP.
- `createDummyPasswordResetSession(token: string, email: string): Promise<PasswordResetSession>` - creates an in-memory 15-minute dummy session for unregistered emails to prevent user enumeration.
- `validatePasswordResetSessionToken(token: string): Promise<PasswordResetAuthSession>`
- `verifyResetCode(sessionId: string, code: string): Promise<{ valid: boolean; error?: string }>` - enforces a 5-attempt limit before deleting the session and cookie.
- `setPasswordResetSessionAsEmailVerified(sessionId: string): Promise<void>`
- `invalidateUserPasswordResetSessions(userId: string): Promise<void>`
- `getCurrentPasswordResetSession(): Promise<PasswordResetAuthSession>` - reads the `password_reset_session` cookie.
- `setPasswordResetSessionTokenCookie(token: string, expiresAt: Date): Promise<void>`
- `deletePasswordResetSessionTokenCookie(): Promise<void>`
- `validatePasswordResetSession(token: string): Promise<{ session: PasswordResetSession; user: any }>` - throws `Error` if missing, expired, or unverified.
- `verifyPasswordResetSessionCode(token: string, code: string): Promise<boolean>`
- `sendPasswordResetEmail(email: string, code: string): Promise<void>`

#### `EmailVerificationService`

- `initEmailVerification(): Promise<void>` - registers a security requirement redirecting unverified users to `${routes.verifyEmail}?unverified`.
- `getUserEmailVerificationRequest(userId: string, id: string): Promise<EmailVerificationRequestType | null>`
- `createEmailVerificationRequest(userId: string, email: string): Promise<EmailVerificationRequestType>` - deletes existing requests for the user and creates a 15-minute OTP request.
- `deleteUserEmailVerificationRequest(userId: string): Promise<void>`
- `sendVerificationEmail(email: string, code: string): Promise<void>`
- `setEmailVerificationRequestCookie(request: EmailVerificationRequestType): Promise<void>` - sets the `email_verification` cookie.
- `deleteEmailVerificationRequestCookie(): Promise<void>`
- `getUserEmailVerificationRequestFromRequest(): Promise<EmailVerificationRequestType | null>`

### Facades and HTTP helpers

All methods on `UserService`, `SessionService`, `PasswordResetService`, and `EmailVerificationService` are also exported as standalone async facade functions that resolve from `authContext()` (or fall back to `app(...)`).

`session.facade.ts` additionally exports:
- `handleAuthMe(): Promise<Response>` - returns JSON `{ session, user }` with HTTP status `200` when authenticated or `401` when unauthenticated.
- `checkEmailAvailability(email: string): Promise<boolean>` - legacy alias for `isEmailAvailable`.

### Ports and IoC tokens

| Token | Symbol | Interface | Default adapter |
| --- | --- | --- | --- |
| `PASSWORD_HASHER` | `Symbol.for("vepr:auth:password-hasher")` | `IPasswordHasher` | `BcryptPasswordHasher` |
| `SECRET_CIPHER` | `Symbol.for("vepr:auth:secret-cipher")` | `ISecretCipher` | `AesSecretCipher` |
| `TOKEN_GENERATOR` | `Symbol.for("vepr:auth:token-generator")` | `ITokenGenerator` | `OsloTokenGenerator` |
| `AUTH_NOTIFICATION_SERVICE` | `Symbol.for("vepr:auth:notification-service")` | `IAuthNotificationService` | `DefaultAuthNotificationService` |
| `USER_REPOSITORY` | `Symbol.for("vepr:auth:user-repository")` | `IUserRepository` | `ActiveRecordUserRepository` |
| `SESSION_REPOSITORY` | `Symbol.for("vepr:auth:session-repository")` | `ISessionRepository` | `ActiveRecordSessionRepository` |
| `PASSWORD_RESET_REPOSITORY` | `Symbol.for("vepr:auth:password-reset-repository")` | `IPasswordResetRepository` | `ActiveRecordPasswordResetRepository` |
| `EMAIL_VERIFICATION_REPOSITORY` | `Symbol.for("vepr:auth:email-verification-repository")` | `IEmailVerificationRepository` | `ActiveRecordEmailVerificationRepository` |
| `AUTH_ROUTES` | `Symbol.for("vepr:auth:routes")` | `AuthRoutesConfig` | `DEFAULT_AUTH_ROUTES` |
| `ROUTER_SERVICE` | `Symbol.for("vepr:router:service")` | `any` | Optional external router service |

### Extensibility registries

`AuthCallbackRegistry<T>` supports both keyed (`register(id, fn)`) and anonymous (`register(fn)`) callbacks, `.unregister()`, `.add()`, `.delete()`, `.has()`, `.clear()`, `.size`, and iteration.

| Registry / Helper | Purpose |
| --- | --- |
| `registerIdentityAugmenter` / `unregisterIdentityAugmenter` / `augmentUser` / `performFullUserAugmentation` | Attach extra fields (such as `roles` and `permissions`) to `FullUser` |
| `registerSessionAugmenter` / `unregisterSessionAugmenter` / `augmentSession` | Attach extra fields and merge `flags` onto `Session` |
| `registerPasswordResetSessionAugmenter` / `unregisterPasswordResetSessionAugmenter` / `augmentPasswordResetSession` | Augment `PasswordResetSession` |
| `registerAuthValidator` / `unregisterAuthValidator` | Intercept `AuthService.signIn()` before session creation (for example, 2FA challenges) |
| `registerPasswordResetValidator` / `unregisterPasswordResetValidator` / `runPasswordResetValidators` | Intercept password reset flows |
| `registerEmailVerificationValidator` / `unregisterEmailVerificationValidator` / `runEmailVerificationValidators` | Intercept email verification flows |
| `registerSecurityRequirement` / `unregisterSecurityRequirement` / `checkSecurity` | Evaluate session security requirements with optional route path exemption |
| `bindAuthContext` / `isAuthContextBound` / `authContext` / `getAuthRoutes` | Manage the bound auth singleton context |

### Infrastructure helpers

- **Crypto**: `BcryptPasswordHasher`, `OsloTokenGenerator`, `AesSecretCipher`, `getEncryptionKey()`, `getAlgorithm(key)`, `encrypt(data)`, `encryptString(data)`, `decrypt(encrypted)`, `decryptToString(data)`, `hashPassword(password)`, `verifyPasswordHash(hash, password)`, `verifyPasswordStrength(password)`.
- **Notifications**: `DefaultAuthNotificationService` (uses `Symbol.for("vepr:communication:mailer")` when available, otherwise logs to `console.info`, and publishes events via `EVENT_BUS`), plus helpers `sendVerifyEmail`, `sendResetPassword`, `sendRecoveryCode`, and `send2FACode`.
- **Setup**: `isSystemInstalled()` checks if any user exists in `users` and publishes `"system:not-installed"` when the count is zero or the table does not exist.

### Domain events

| Event | Payload |
| --- | --- |
| `system:auth:validate-factors` | `{ userId: string; email: string }` |
| `system:auth:session-created` | `{ session: Session; user: User }` |
| `system:auth:login` | `{ session: Session; user: User }` |
| `system:auth:user-created` | `{ userId: string; email: string; name: string }` |
| `system:auth:signup` | `{ session: Session; user: User }` |
| `system:auth:register` | `{ session: Session; user: User }` |
| `system:auth:signed-out` | `{ user: User }` |
| `system:auth:password-reset:requested` | `{ userId?: string; email: string; code?: string }` |
| `system:auth:password-reset:completed` | `{ userId: string }` |
| `system:auth:verification-requested` | `{ userId?: string; email: string; code?: string }` |
| `system:auth:email-verified` | `{ userId: string; email: string }` |
| `system:auth:recovery-code:generated` | `{ email: string; recoveryCode: string }` |
| `system:auth:2fa-code:requested` | `{ email: string; code: string }` |
| `system:not-installed` | `{ timestamp: number }` |

## Practical usage examples

### Authenticating and reading the current session

```ts
import { app } from "@vepr/core";
import { AuthService, getCurrentSession } from "@vepr/auth";

const auth = await app(AuthService);

const result = await auth.signIn({
  email: "alice@example.com",
  password: "super-secret-password",
});

if (result.status === "SUCCESS") {
  console.log("Signed in:", result.user.email);
} else if (result.status === "CHALLENGE_REQUIRED") {
  console.log("Challenge required:", result.type);
} else {
  console.error("Sign-in failed:", result.message);
}

// Later, inside a request context:
const { session, user } = await getCurrentSession();
```

### Registering a custom security requirement and identity augmenter

```ts
import {
  registerIdentityAugmenter,
  registerSecurityRequirement,
  checkSecurity,
} from "@vepr/auth";

registerIdentityAugmenter("app:profile", async (user) => ({
  displayName: user.name.trim(),
}));

registerSecurityRequirement("app:onboarding", async (_session, user, path) => {
  if (path?.startsWith("/onboarding")) {
    return { satisfied: true };
  }
  if (!user.emailVerifiedAt) {
    return { satisfied: false, redirect: "/verify-email" };
  }
  return { satisfied: true };
});
```

### Exposing the `/api/auth/me` route handler

```ts
export { handleAuthMe as GET } from "@vepr/auth";
```
