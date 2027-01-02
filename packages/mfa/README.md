# `@vepr/mfa`

Optional Multi-Factor Authentication for Vepr. Owns MFA factors, challenges,
verification state, the policy engine, and step-up flows. It does not own
users or sessions and has no dependency on `@vepr/rbac`.

## Architecture

`@vepr/mfa` is optional and framework-independent. It depends on `@vepr/core`
and `@vepr/orm`. `@vepr/auth` is an optional peer dependency: when present,
MFA integrates through public auth contracts (sessions, security
requirements, events) without adding MFA code to `@vepr/auth`.

### Key directories

| Directory | Responsibility |
| --- | --- |
| `src/mfa.service.ts` | `MfaService`: `require`, factor management, recovery codes, challenge verification |
| `src/challenges/` | `ChallengeManager`: create, consume, get challenges |
| `src/verification/` | `VerificationManager`: create, find, invalidate verifications |
| `src/crypto/` | TOTP (RFC 6238) and recovery codes |
| `src/drivers/` | Driver registry, TOTP and Passkey drivers |
| `src/policy/` | Policy registry, policy engine, default policy provider |
| `src/models/` | ActiveRecord models (`MfaFactor`, `MfaChallenge`, `MfaVerification`, `MfaRecoveryCode`) |
| `src/migrations/` | `0001_create_mfa_tables` |
| `src/providers/` | `MfaServiceProvider` wiring |
| `src/composition.ts` | `withMfa` application builder extension |

### Package exports

| Subpath | Contents |
| --- | --- |
| `@vepr/mfa` | All public types, services, managers, drivers, crypto, policy engine, `MfaServiceProvider`, `withMfa` |
| `@vepr/mfa/models` | ActiveRecord models |
| `@vepr/mfa/migrations` | `mfaMigrations`, `runMfaMigrations()` |

## Configuration

```ts
import { Application } from "@vepr/core";
import { DatabaseServiceProvider } from "@vepr/orm";
import { MfaServiceProvider } from "@vepr/mfa";

const app = Application.configure()
  .use(DatabaseServiceProvider)
  .withMfa({
    enabled: true,
    required: false,
    drivers: {
      totp: { enabled: true },
      passkey: {
        enabled: true,
        rpId: "app.example",
        rpName: "Example",
        origins: ["https://app.example"],
      },
    },
    recoveryCodes: { enabled: true, count: 10 },
    enrollment: { gracePeriod: 86400 },
    verification: { defaultTtl: 300, ttlByOperation: { delete_article: 10 } },
    requireForOperations: ["admin:delete"],
  })
  .create();
```

Defaults preserve a safe posture:

- `enabled = false` (MFA inactive unless turned on).
- `required = false`.
- TOTP driver enabled by default when MFA is enabled.
- Passkey driver disabled by default.
- Recovery codes enabled by default.
- `verification.defaultTtl = 300` seconds.

Environment variables: `ENCRYPTION_KEY` is expected to provide the secret
cipher used to protect TOTP secrets at rest (see security notes).

## Step-up flow

```ts
import { MFA_SERVICE } from "@vepr/mfa";

const mfa = await container.resolve(MFA_SERVICE);

const result = await mfa.require({
  userId,
  sessionId,
  operation: "admin:delete",
});

if (result.status === "verification_required") {
  // Show challenge UI using result.challengeId and result.allowedMethods.
  const ok = await mfa.verifyChallenge(result.challengeId!, userCode);
  if (ok) {
    // Operation may proceed.
  }
} else if (result.status === "verified") {
  // Already verified within TTL; proceed.
} else if (result.status === "enrollment_required") {
  // User must enroll a factor first.
}
```

## TOTP

```ts
const { factorId, secret, uri } = await mfa.enrollTotp(
  userId,
  "user@example.com",
  "Example",
);
// Show `uri` as a QR code; `secret` is shown once.
const ok = await mfa.verifyTotpEnrollment(factorId, codeFromApp);
```

`crypto/totp.ts` implements RFC 6238 (SHA-1/256/512, configurable digits and
period, windowed verification).

## Passkeys

Use `PasskeyDriver` directly for registration and authentication ceremonies:

```ts
const driver = service.driverRegistry.get("passkey") as PasskeyDriver;
const options = await driver.beginRegistration(userId, userName);
// ... client ceremony ...
const result = await driver.finishRegistration(response, expectedChallenge);
```

Passkeys are implemented with `@simplewebauthn/server`.

## Recovery codes

```ts
const codes = await mfa.generateRecoveryCodes(userId); // shown once
const ok = await mfa.useRecoveryCode(userId, enteredCode); // single use
```

Recovery codes are hashed with SHA-256 and stored hashed. Used codes are
marked and cannot be reused.

## Policy engine

Policies combine multiple `MfaPolicyProvider` implementations. Resolution
rules:

- `required`: logical OR across providers.
- `allowedMethods`: intersection; conflicts fail closed.
- `verificationTtl`: minimum of provided positive values (default 300).
- Provider errors fail closed (required with no methods).
- No providers means not required.

Register custom providers:

```ts
service.policyRegistry.register(myProvider);
```

## Security

- TOTP secrets are encrypted at rest. The current implementation uses a
  base64 placeholder; production deployments should wire `SECRET_CIPHER`
  from `@vepr/auth` for real encryption.
- Recovery codes are hashed (SHA-256) and single-use.
- Challenges are single-use, time-limited, and bound to user, session and
  operation.
- Verifications are bound to session and operation with a TTL.
- Policy resolution fails closed.
- MFA never creates users or sessions; it relies on `@vepr/auth` for those.

## Migrations

Migrations `0001_create_mfa_tables` and `0002_add_timestamps` create and update
`mfa_factors`, `mfa_challenges`, `mfa_verifications`, and
`mfa_recovery_codes`. Migrations run automatically when a database is
connected and `autoMigrate` is not disabled.
