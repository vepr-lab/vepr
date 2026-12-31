# Vepr documentation

Vepr is a modular application framework for building structured, scalable TypeScript applications with a cohesive application core, lifecycle, dependency injection, reusable modules, and framework adapters.

Rather than replacing your HTTP server or UI renderer, Vepr separates your application architecture into four layers:

- **Vepr Core (`@vepr/core`)**: Application lifecycle (`Application`, `ServiceProvider`), asynchronous IoC container, configuration, events, and transport-agnostic error handling.
- **Vepr Modules (`@vepr/*`)**: Reusable capabilities including database ORM (`@vepr/orm`), authentication (`@vepr/auth`), RBAC (`@vepr/rbac`), Redis cache driver (`@vepr/cache-redis`), CLI (`@vepr/core/cli`), queue drivers (`@vepr/queue-database`, `@vepr/queue-redis`), mail (`@vepr/mail`), storage (`@vepr/storage`), settings (`@vepr/settings`), internationalization (`@vepr/intl`), and UI components (`@vepr/ui`).
- **Vepr Adapters (`@vepr/core/next`, `@vepr/core/hono`)**: Transport providers (`NextTransportServiceProvider` for Next.js and `HonoTransportServiceProvider` + `veprHonoMiddleware` for Hono) that bind `COOKIE_STORE` and `REQUEST_CONTEXT`, while defaulting to in-memory adapters (`MemoryCookieStore`, `MemoryRequestContext`) in standalone runtimes and tests.
- **Vepr Applications**: Your application composition root and domain services built on top of Vepr Core, modules, and adapters.

## How Vepr works

Every Vepr application starts from a central composition root (for example, `lib/vepr.ts` in Next.js) powered by `@vepr/core`. When `app.bootstrap()` runs, it automatically prepends `KernelServiceProvider` (which registers `ConfigService`, `EventBus`, and fallback in-memory HTTP ports) followed by the transport and feature `ServiceProvider` classes your application registers:

```ts
import { Application } from "@vepr/core";
import { NextTransportServiceProvider } from "@vepr/core/next";
import { DatabaseServiceProvider } from "@vepr/orm";
import { AuthServiceProvider } from "@vepr/auth";
import { StorageServiceProvider } from "@vepr/storage";

export const app = Application.configure()
  .use(NextTransportServiceProvider)
  .use(DatabaseServiceProvider)
  .use(AuthServiceProvider)
  .use(StorageServiceProvider)
  .create();
```

<!-- prettier-ignore -->
> [!NOTE]
> Vepr is currently pre-1.0 (Early Access). Core APIs are usable today and covered by workspace tests, while minor releases may introduce breaking changes as the framework matures.

## Core ecosystem packages

Vepr is distributed as a set of focused packages. You can adopt the full stack or install individual packages incrementally:

| Package          | Description                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@vepr/core`   | IoC dependency injection container, `Application` lifecycle builder, asynchronous `eventBus`, `ConfigService`, and `AppError` / `Result<T>` helpers.                             |
| `@vepr/cache-redis` | Redis driver (`RedisCacheProvider`) for `@vepr/core` `ICacheProvider`. |
| `@vepr/core/cli` | Console application runner (`ConsoleApplication`), `Command` base class, and the `vepr` CLI binary.                                                                                      |
| `@vepr/orm` | Knex-powered Active Record ORM (`Model`), fluent `QueryBuilder`, relations (`belongsTo`, `hasMany`, polymorphic `morphMany` / `morphToMany`), `AsyncLocalStorage` transactions, and schema migrations.  |
| `@vepr/auth`     | Session management, password hashing (`bcrypt`), AES-GCM encryption, email verification, and authentication facades (`signIn`, `signUp`, `signOut`).                                     |
| `@vepr/rbac`     | Role-based access control (`RbacServiceProvider`, roles, permissions, assignments, and access policies).                                                                                 |
| `@vepr/intl`     | Server and client internationalization, ICU message formatting (`intl-messageformat`), and React adapters (`./react`, `./react/server`).                                            |
| `@vepr/mail`     | Pluggable email delivery (`sendMail`) with SMTP/Nodemailer, Resend, console development logging, and custom transport adapters (`CUSTOM_MAILER`).                                        |
| `@vepr/settings` | Database-persisted key-value application settings (`SettingsService`) with cache integration.                                                                                            |
| `@vepr/storage`  | File upload and deletion router (`StorageService`) with a hardened `LocalFileProvider`, S3 adapter, and custom driver contracts (`IStorageProvider`).                                    |
| `@vepr/queue-database` | SQL database driver (`DatabaseJobQueue`) and migrations for `@vepr/core` `IJobQueue`. |
| `@vepr/queue-redis` | Redis driver (`RedisJobQueue`) for `@vepr/core` `IJobQueue`. |
| `@vepr/ui`       | Accessible React 19 and Tailwind CSS v4 component library built on `@base-ui/react` primitives with Bauhaus Neo-Brutalist styling.                                                         |
| `create-vepr`    | Project scaffolding CLI (`bun create vepr@latest`) for initializing new Next.js (`basic-next`) Vepr applications.                                                                          |

## Polymorphic ORM traits

In addition to the core infrastructure packages, Vepr ships four reusable polymorphic traits for `@vepr/orm` models:

| Trait package         | Description                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@vepr/translatable`  | Stores multilingual model attributes in a single polymorphic `translations` table with proxy property access and locale-scoped queries.                 |
| `@vepr/taggable`      | Attaches polymorphic, translatable tags (`tags` and `taggables` tables) to any model with query scopes (`whereTag`, `whereAnyTag`, `whereAllTags`).     |
| `@vepr/categorizable` | Organizes models into hierarchical parent-child category trees (`categories` and `categorizables` tables).                                                               |
| `@vepr/commentable`   | Adds threaded polymorphic comments, nested replies, and moderation statuses (`pending`, `approved`, `spam`, `rejected`, `trash`) to any model.          |

## Getting started path

Follow these guides in order to set up and structure your first Vepr application:

1. [Installation and scaffolding](./getting-started/installation.md) - create a new project with `create-vepr` (`basic-next`) or add Vepr packages to an existing TypeScript application.
2. [Your first application](./getting-started/first-application.md) - build a composition root, register transport and feature providers, and resolve services from the container.
3. [Next.js integration](./getting-started/nextjs-integration.md) - wire Vepr into Next.js `instrumentation.ts`, Server Components, Server Actions, and Route Handlers.
4. [Project structure and configuration](./getting-started/project-structure.md) - understand the directory layout and `vepr.config.ts`.

## Kernel fundamentals (`@vepr/core`)

Dive deeper into the core architectural primitives provided by `@vepr/core`:

- [IoC container and service providers](./fundamentals/ioc-and-providers.md) - dependency injection tokens, `@Injectable()` and `@Inject()`, `ServiceProvider` lifecycle hooks, and `Application.configure()`.
- [Configuration and error handling](./fundamentals/configuration-and-errors.md) - `vepr.config.ts`, `ConfigService` (`CONFIG_SERVICE`), domain errors with `AppError`, and Server Action `Result<T>` helpers (`ok`, `handleActionError`).
- [Events and caching](./fundamentals/events-and-cache.md) - publish-subscribe `EventBus` (`EVENT_BUS`) and `CACHE_PROVIDER` (`MemoryCacheProvider` from `@vepr/core`).
- [Console and CLI commands](./fundamentals/cli.md) - the `vepr` console runner (`ConsoleApplication`), built-in commands, and custom `Command` classes (`@vepr/core/cli`).

## Packages (`@vepr/*`)

Each package in the Vepr ecosystem ships its own complete documentation in `packages/<name>/README.md` (synced into the **Packages** section on `vepr.eu/docs`):

- **Core & utilities**: `@vepr/core`, `@vepr/cache-redis`, `@vepr/orm`
- **Features & infrastructure**: `@vepr/auth`, `@vepr/rbac`, `@vepr/intl`, `@vepr/mail`, `@vepr/settings`, `@vepr/storage`, `@vepr/queue-database`, `@vepr/queue-redis`, `@vepr/ui`, `create-vepr`
- **Polymorphic ORM traits**: `@vepr/translatable`, `@vepr/taggable`, `@vepr/categorizable`, `@vepr/commentable`

## Guides

Explore cross-cutting recipes and production best practices:

- [Testing Vepr applications](./guides/testing.md) - container isolation, SQLite `:memory:` databases, `MemoryCookieStore`, and `BufferedOutput`.
- [Deployment and production readiness](./guides/deployment-and-production.md) - Docker containerization, Next.js `force-dynamic` boundaries, environment variables, CI migrations, and PaaS hosting.
- [Background tasks, queues, and distributed cache](./guides/background-jobs-and-cache.md) - non-blocking execution with `after()`, `EventBus` topics, `@vepr/core/queue` and external queue drivers, BullMQ workers, and `RedisCacheProvider`.
- [Input validation and rate limiting](./guides/validation-and-rate-limiting.md) - schema validation (`@vepr/core/validation`) and fixed-window protection (`@vepr/core/rate-limit`).
- [Application security and HTTP hardening](./guides/security.md) - `verifySameOrigin` CSRF checks, `ENCRYPTION_KEY` secrets, HTTP-only sessions, rate limiting, and upload hardening.
- [Troubleshooting and frequently asked questions](./guides/troubleshooting.md) - solving database connection exhaustion, SQLite locks, migration recovery, CLI headers, and hydration warnings.

## Tutorials

Build complete end-to-end applications step by step:

- [Building a full-stack multilingual blog CMS](./tutorials/fullstack-blog-cms.md) - combine `@vepr/orm`, `@vepr/translatable`, `@vepr/taggable`, and `@vepr/auth` into a working CMS.
- [Building REST APIs and microservices with Vepr](./tutorials/rest-api-microservices.md) - expose REST endpoints with Next.js Route Handlers.

## Reference

- [Environment variables](./reference/environment-variables.md) - Complete environment configuration reference across `@vepr/*` packages.
