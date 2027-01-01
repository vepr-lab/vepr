---
name: vepr
description: Comprehensive guide for building applications and packages with the @vepr/* ecosystem. Use when working with @vepr/core (including ./ioc, ./events, ./errors, ./http, ./config, ./cache, ./queue, ./rate-limit, ./validation, ./cli, ./server, ./next, ./hono), @vepr/orm, @vepr/auth, @vepr/rbac, @vepr/cache-redis, @vepr/queue-database, @vepr/queue-redis, @vepr/intl, @vepr/mail, @vepr/settings, @vepr/storage, @vepr/ui, or Vepr ORM traits (@vepr/translatable, @vepr/taggable, @vepr/categorizable, @vepr/commentable).
license: MIT
---

# Vepr Ecosystem Guide (`@vepr/*`)

Vepr is a modular TypeScript application framework structured around **Clean Architecture + DDD**, an asynchronous **IoC container**, **Service Providers**, and **Ports & Adapters**.

---

## 1. Package Map

| Package                | Role & Key Exports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@vepr/core`           | Core IoC (`Container`, `ServiceProvider`, `Injectable`, `Inject`), `Application.configure()`, `EventBus`, `ConfigService`, `AppError` / `Result<T>`, HTTP ports (`COOKIE_STORE`, `REQUEST_CONTEXT`), built-in cache (`ICacheProvider`, `CACHE_PROVIDER`), queue (`IJobQueue`, `JOB_QUEUE`), rate-limit (`IRateLimiter`, `RATE_LIMITER`, `assertRateLimit`), validation (`validateInput`, `formDataToObject`), and CLI (`ConsoleApplication`, `Command`, `vepr` binary). Subpaths: `./ioc`, `./events`, `./errors`, `./http`, `./config`, `./cache`, `./queue`, `./rate-limit`, `./validation`, `./cli`, `./server`, `./next`, `./hono`. |
| `@vepr/cache-redis`    | Redis cache driver (`RedisCacheProvider`) for `@vepr/core` cache.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `@vepr/orm`            | Knex-backed Active Record `Model`, `QueryBuilder`, relations, `AsyncLocalStorage` transactions, migrations, factories/seeders, and CLI migration commands (`./cli`).                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `@vepr/auth`           | Identity, sessions, bcrypt hashing, AES-GCM secrets, password reset, email verification, OAuth strategies, background-job notifications, and use-case facades (`signIn`, `signUp`, `signOut`, `getCurrentSession`). Subpaths: `./models`, `./migrations`.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `@vepr/rbac`           | Subject-based authorization: roles, permissions, assignments, role hierarchy, subject inheritance, multi-tenancy/scope, policy engine, `RbacServiceProvider`, `RbacService`, `subject()`, `can`/`authorize`/`explain`. Works standalone with `@vepr/orm` or with `@vepr/auth`. Subpaths: `./models`, `./migrations`.                                                                                                                                                                                                                                                                                    |
| `@vepr/settings`       | Database-persisted key-value settings (`SettingsService`, `Setting`) backed by `@vepr/core` cache. Subpaths: `./models`, `./migrations`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `@vepr/intl`           | ICU message formatting (`IntlServiceProvider`, `getTranslation`, locale detection) and React adapters (`./react`, `./react/server`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `@vepr/mail`           | Mailer port (`MAILER`, `IMailer`, `sendMail`) with console, Nodemailer, and Resend adapters.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `@vepr/storage`        | Storage port (`STORAGE_SERVICE`, `IStorageProvider`, `StorageService`) with local disk and S3 adapters. Subpath: `./contracts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `@vepr/queue-database` | SQL database driver for `@vepr/core` job queue.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `@vepr/queue-redis`    | Redis driver for `@vepr/core` job queue.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `@vepr/ui`             | Framework-agnostic React UI components and Tailwind CSS v4 tokens (`./components/*`, `./components/ui/*`, `./hooks/*`, `./lib/*`, `./globals.css`). |
| `vepr-*` traits        | Polymorphic ORM traits: `@vepr/translatable`, `@vepr/taggable`, `@vepr/categorizable`, `@vepr/commentable` (`./migrations`, `./testing`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `create-vepr`          | Project scaffolding CLI (`basic-next` Next.js App Router template).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

---

## 2. Clean Architecture & Package Conventions

1. **Unidirectional layer flow**:
   - `domain/` - Entities, value objects, domain policies, domain errors (no imports from `application/`, `infrastructure/`, `providers/`, or `@vepr/orm`).
   - `application/` - Use cases, services, facades, and ports/contracts (no imports from `infrastructure/`, `providers/`, or `@vepr/orm`).
   - `infrastructure/` - Active Record models, repositories, migrations, and concrete adapters.
   - `providers/` - `ServiceProvider` classes wiring ports to adapters in `register()` and running startup tasks in `boot()`.
   - `adapters/` - Framework-specific integrations (`next`, `react`), isolated from core logic.
2. **Application-owned Server Actions & UI**:
   - `@vepr/auth` and `vepr-*` trait packages do **not** ship Next.js Server Actions or React UI components. Applications define their own thin Server Actions / API handlers that call `bootstrap()`, validate input with `@vepr/core/validation`, and invoke package use cases/facades.
3. **Logging**:
   - Use standard `console.log`, `console.warn`, and `console.error` with a `[vepr:<scope>]` prefix. Do not introduce custom logger abstractions.
4. **ESM & Dependencies**:
   - Pure ESM (`"type": "module"`) with explicit `.js` extensions on all relative TypeScript imports in `src/`.
   - Published `@vepr/*` dependencies must use exact matching semver versions, never `"workspace:*"`.

---

## 3. Composition Root Pattern

Assemble providers in a single composition root (for example, `lib/vepr.ts`). Built-in `@vepr/core` bindings (cache, job queue, rate-limit, CLI) are registered automatically in the application container and can be configured via `.withCache(...)`, `.withQueue(...)`, and `.withRateLimit(...)`:

```ts
import "@vepr/auth";
import "@vepr/rbac";
import { Application } from "@vepr/core";
import { NextTransportServiceProvider } from "@vepr/core/next";
import { DatabaseServiceProvider } from "@vepr/orm";

export const app = Application.configure()
  .use(NextTransportServiceProvider)
  .use(DatabaseServiceProvider)
  .withAuth()
  .withRbac()
  .create();

let bootstrapPromise: Promise<void> | null = null;

export async function bootstrap(): Promise<void> {
  if (app.isBootstrapped()) {
    return;
  }
  if (!bootstrapPromise) {
    bootstrapPromise = app.bootstrap().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}
```

Supported HTTP transport providers in `@vepr/core`:

- `@vepr/core/next` (`NextTransportServiceProvider`)
- `@vepr/core/hono` (`HonoTransportServiceProvider`, `veprHonoMiddleware`)
- In-memory fallbacks (`MemoryCookieStore`, `MemoryRequestContext`) are bound automatically by `@vepr/core` for CLI commands and tests.

### Service Providers & IoC

- Extend `ServiceProvider` (`register()`, `boot()`, `commands()`) to wire ports and adapters into the container.
- Use `@Injectable()` and `@Inject(TOKEN)` (or resolve with `await app(TOKEN)` / `await app.container.resolve(TOKEN)`).
- Use `ConfigService` (`@vepr/core/config`) and `VeprConfigProvider` to read environment-backed configuration.

### Scaffolding (`create-vepr`)

Initialize new projects with:

```bash
bun create vepr my-app
# or
npx create-vepr my-app --template=basic-next --no-install
```

---

## 4. Verification Commands

Run these from the repository root after making changes:

- `bun run check:write` - format and lint with Biome.
- `bun run build:packages` - compile all packages and verify TypeScript (`tsc`).
- `bun run test` - run Vitest suites across workspaces.
- `bun run check:docs` - validate links, anchors, and `meta.json` in `docs/developer-docs/`.

---

## 5. Package Reference Guides

Read the relevant reference file in `references/` when working on a specific package:

| Reference | Packages Covered |
| --- | --- |
| [`references/core.md`](./references/core.md) | `@vepr/core` (IoC, `ServiceProvider`, `EventBus`, `AppError`, `ConfigService`, HTTP ports, cache, queue, rate-limit, validation) & `@vepr/core/cli` |
| [`references/orm.md`](./references/orm.md) | `@vepr/orm` (`Model`, `QueryBuilder`, relations, `transaction()`, migrations, `Seeder`) & ORM traits |
| [`references/auth.md`](./references/auth.md) | `@vepr/auth` (`AuthService`, sessions, verification, password reset, `checkSecurity`, augmentations, validators) |
| [`references/rbac.md`](./references/rbac.md) | `@vepr/rbac` (roles, permissions, assignments, `evaluateRolesAndPermissions`, `getUserRbacData`) |
| [`references/cache-queue.md`](./references/cache-queue.md) | `@vepr/cache-redis`, `@vepr/queue-database`, `@vepr/queue-redis` |
| [`references/modules.md`](./references/modules.md) | `@vepr/intl` (+ React adapters), `@vepr/mail`, `@vepr/settings`, `@vepr/storage` |
| [`references/ui-scaffolding.md`](./references/ui-scaffolding.md) | `@vepr/ui` & `create-vepr` |
