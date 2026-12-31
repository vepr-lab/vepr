# Vepr ecosystem architecture

This document describes the architectural foundation of the Vepr framework, the
monorepo structure, dependency invariants, IoC design patterns, and how packages
integrate with the Next.js runtime.

---

## 1. Monorepo organization

The Vepr ecosystem is organized as a Bun monorepo comprising framework packages,
scaffolding templates, and documentation.

```
vepr-repo/
├── apps/                    # Deployable applications and web portals
├── packages/                # Core framework packages (published to npm)
│   ├── kernel/              # Lifecycle, IoC, events, config, HTTP, cache, queue, rate-limit, validation, CLI, Next.js adapter
│   ├── cache-redis/         # Redis driver for @vepr/core cache provider
│   ├── orm/                 # Active Record ORM, Knex query builder, migrations
│   ├── auth/                # Users, hashed sessions, password reset, verification
│   ├── rbac/                # Role-based access control and permissions
│   ├── mail/                # Mailer port, SMTP/Resend/console transports
│   ├── storage/             # File storage port, local disk and S3 adapters
│   ├── intl/                # ICU translation service, locale negotiation, React adapters
│   ├── queue-database/      # SQL database driver for @vepr/core job queue
│   ├── queue-redis/         # Redis driver for @vepr/core job queue
│   ├── settings/            # Database-persisted key/value settings with cache
│   ├── ui/                  # Shared React UI components and Tailwind theme
│   ├── create-vepr/         # Application scaffolder CLI (`bun create vepr`)
│   └── vepr-*/              # Specialized ORM traits (categorizable, commentable, etc.)
├── templates/               # Starters used by `create-vepr` (`basic-next`)
└── docs/                    # Documentation sources
    ├── developer-docs/      # Application developer documentation
    └── maintainer-notes/    # Maintainer guidelines and technical architecture
```

### Unified monorepo and Bun workspaces

The core packages under `packages/*`, templates under `templates/*`, and
applications under `apps/*` are unified directly within this repository
and managed as **Bun workspaces** in root `package.json`:

```json
"workspaces": [
  "apps/*",
  "packages/*",
  "templates/*"
]
```

Bun creates symlinks in `node_modules` resolving local workspace dependencies
instantly without requiring continuous npm registry round-trips.

---

## 2. Layered architecture and dependency invariants

Vepr enforces a strict unidirectional dependency graph. Lower-level packages
must never import from higher-level packages.

```mermaid
flowchart TD
  subgraph Layer0["Layer 0: Core Foundation"]
    Kernel["@vepr/core"]
  end

  subgraph Layer1["Layer 1: Infrastructure Ports & Utilities"]
    Cache["@vepr/cache-redis"]
    Database["@vepr/orm"]
    Mail["@vepr/mail"]
    Storage["@vepr/storage"]
    Intl["@vepr/intl"]
    QueueDb["@vepr/queue-database"]
    QueueRedis["@vepr/queue-redis"]
  end

  subgraph Layer2["Layer 2: Persisted Services"]
    Settings["@vepr/settings"]
  end

  subgraph Layer3["Layer 3: Authentication & Authorization"]
    Auth["@vepr/auth"]
    Rbac["@vepr/rbac"]
  end

  subgraph Layer4["Layer 4: Presentation & Traits"]
    UI["@vepr/ui"]
    Traits["ORM Traits (@vepr/translatable, etc.)"]
  end

  subgraph Layer5["Layer 5: Applications & Templates"]
    Apps["apps/* & templates/*"]
  end

  Kernel --> Cache
  Kernel --> Database
  Kernel --> Mail
  Kernel --> Storage
  Kernel --> Intl
  Kernel --> QueueDb
  Kernel --> QueueRedis

  Kernel --> Settings
  Database --> Settings

  Kernel --> Auth
  Database --> Auth
  Kernel --> Rbac
  Database --> Rbac
  Auth -.-> Rbac

  Kernel --> Apps
  Database --> Apps
  Auth --> Apps
```

### Dependency invariants table

The following table defines the permitted internal dependencies and architectural responsibilities for each package in the monorepo:

| Package | Allowed Internal Dependencies | Architectural Role |
|---|---|---|
| `@vepr/core` | *None* | Foundation: IoC, event bus, config, HTTP contracts, in-memory cache, job queue & rate limiter ports, schema validation, console CLI (`cli`), isolated Next.js adapter (`next`). |
| `@vepr/cache-redis` | `@vepr/core` | Caching: Redis driver (`RedisCacheProvider`) for `@vepr/core` `ICacheProvider`. |
| `@vepr/orm` | `@vepr/core` | ORM: Active Record Model, Knex connection pool, migrations, isolated CLI migration commands (`cli`). |
| `@vepr/mail` | `@vepr/core` | Communication: Mailer port, message formatter, SMTP/Resend/console transports. |
| `@vepr/storage` | `@vepr/core` | File persistence: Storage port, disk and S3 adapters. |
| `@vepr/intl` | `@vepr/core` | Localization: Message catalogs, ICU formatting, locale negotiation, React adapters (`react`, `react/server`). |
| `@vepr/queue-database` | `@vepr/core` (optional peer: `@vepr/orm`) | Background jobs: SQL database driver (`DatabaseJobQueue`) and migrations for `@vepr/core` `IJobQueue`. |
| `@vepr/queue-redis` | `@vepr/core` | Background jobs: Redis driver (`RedisJobQueue`) for `@vepr/core` `IJobQueue`. |
| `@vepr/settings` | `@vepr/core`, `@vepr/orm` | Key/value store: Database-backed configuration cache. |
| `@vepr/auth` | `@vepr/core`, `@vepr/orm` | Identity: Users, sessions, password hashing, password reset, email verification. |
| `@vepr/rbac` | `@vepr/core`, `@vepr/orm` (optional peer: `@vepr/auth`) | Authorization: Roles, permissions, assignments, and access policies. |
| `@vepr/ui` | *None (framework-agnostic React)* | Design system: Tailwind components, buttons, form controls, dialogs. |

---

## 3. Core runtime concepts

The runtime architecture centers on dependency injection, lifecycle hooks, and decoupled service ports.

### Inversion of Control (IoC) and service providers

Vepr applications and packages coordinate through an Inversion of Control (IoC)
container provided by `@vepr/core`.

- **`Container`**: A dependency injection container that supports
  transient instances, singletons, value bindings, and factory resolutions.
- **`ServiceProvider`**: The unit of packaging in Vepr. Every package provides
  one or more service providers implementing lifecycle hooks:
  - `register()`: Binds tokens, interfaces, and singletons into
    the container. No side effects or database access should occur here.
  - `boot()`: Asynchronously initializes services, connects to databases, runs
    bootstrap checks, or subscribes to events.

```ts
import { ServiceProvider } from "@vepr/core";

export class DatabaseServiceProvider extends ServiceProvider {
  override register(): void {
    // 1. Bind tokens and singletons
    this.container.register({
      token: DATABASE_SERVICE,
      useFactory: () => new DatabaseService(this.container),
      singleton: true,
    });
  }

  override async boot(): Promise<void> {
    // 2. Perform asynchronous startup tasks
    const db = await this.container.resolve(DATABASE_SERVICE);
    await db.verifyConnection();
  }
}
```

### Ports and adapters (hexagonal architecture)

Vepr packages decouple domain logic from concrete infrastructure using typed
ports:

1. **Port (interface):** Declared in the service package or `@vepr/core` (for example,
   `IMailer`, `IStorageProvider`, `ICacheProvider`).
2. **Adapter (implementation):** Provided by the service package or application
   (for example, `NodemailerMailService`, `LocalFileProvider`, `MemoryCacheProvider`).
3. **Binding token:** A unique symbol, class, or string used to register and resolve the
   adapter through the container (for example, `MAILER`, `STORAGE_SERVICE`, `CACHE_PROVIDER`).

This pattern enables seamless swapping of infrastructure during testing (such as
in-memory mailers or mock storage) without altering business logic.

---

## 4. Composition root and module augmentation

Vepr applications configure and boot their active service providers through a centralized composition root.

### The composition root (`lib/vepr.ts`)

Applications assemble their active packages in a single composition root:

```ts
// lib/vepr.ts
import { Application } from "@vepr/core";
import { DatabaseServiceProvider } from "@vepr/orm";
import { AuthServiceProvider } from "@vepr/auth";

export const app = Application.configure()
  .use(DatabaseServiceProvider)
  .use(AuthServiceProvider)
  .create();

export async function bootstrap() {
  await app.bootstrap();
  return app;
}
```

### Module augmentation via `composition.ts`

To provide an ergonomic fluent API on `ApplicationBuilder` (for example,
`.withMigrations()`, `.withMail()`, `.withCache()`, `.withSettings()`), packages use TypeScript
**module augmentation**:

```ts
// packages/mail/src/composition.ts
import { ApplicationBuilder } from "@vepr/core";
import { MailServiceProvider } from "./provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    withMail(): this;
  }
}

ApplicationBuilder.prototype.withMail = function (
  this: ApplicationBuilder,
): ApplicationBuilder {
  return this.use(MailServiceProvider);
};
```

When an application imports `@vepr/mail`, TypeScript automatically broadens
`ApplicationBuilder` to include `.withMail()`.

---

## 5. Next.js runtime boundary

Vepr is engineered to augment Next.js, not replace it:

- **Next.js retains authority over:**
  - Route handlers (`app/api/**/route.ts`)
  - React Server Components (RSC) and client component rendering
  - Build-time bundling, code splitting, and Turbopack
  - Edge and Node.js deployment adapters (Vercel, Docker, standalone)
- **Vepr provides:**
  - Domain application lifecycle and IoC container
  - Active Record ORM and migrations
  - Session authentication, RBAC, and Server Action Result validation
  - Pluggable extension points and modular routing

### Preventing build-time side effects

Because Next.js executes server code during static generation, application
composition roots must avoid running database migrations or initiating socket
connections during top-level module evaluation.

`bootstrap()` is therefore cached and executed explicitly inside runtime
entry points (such as `app/layout.tsx` or Server Actions), guarded by runtime
checks (`process.env.NEXT_PHASE !== "phase-production-build"`).

---

## 6. Automated boundary enforcement and build ordering

Architectural invariants across `packages/*` are verified during package builds:

1. **Kernel framework independence**: `@vepr/core` may only import `next/*` inside `packages/core/src/adapters/next/`.
2. **Clean trait dependencies**: ORM traits keep `@faker-js/faker` in `devDependencies` only, and `@vepr/commentable` keeps `@vepr/auth` as an optional `peerDependency`.
3. **UI subpath boundaries**: `@vepr/ui` exposes presentational primitives, hooks, and utilities through dedicated subpaths (`./components/*`, `./hooks/*`, `./lib/*`, `./globals.css`).
4. **Mail decoupling**: `@vepr/mail` must never import from `@vepr/auth`.
5. **Layered dependency graph**: Every `packages/*/package.json` and `packages/*/src/**/*.{ts,tsx}` import is checked against the permitted internal `@vepr/*` dependency list for its layer.

### Package build ordering

Because `bun --filter './packages/**' build` resolves build order from
`dependencies` (and not `peerDependencies`), `@vepr/ui` is built first by the root
`build:packages` script before the remaining packages.
