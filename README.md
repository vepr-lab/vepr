[![CI](https://github.com/vepr-lab/vepr/actions/workflows/ci.yml/badge.svg)](https://github.com/vepr-lab/vepr/actions/workflows/ci.yml)
[![Release](https://github.com/vepr-lab/vepr/actions/workflows/release.yml/badge.svg)](https://github.com/vepr-lab/vepr/actions/workflows/release.yml)
[![skills.sh](https://www.skills.sh/b/vepr-lab/vepr)](https://www.skills.sh/vepr-lab/vepr)

# Vepr Framework

The [Vepr Framework](https://vepr.eu) _(vɛpər)_ is a modular TypeScript application framework for building structured, scalable applications with a cohesive application core, lifecycle, dependency injection, reusable modules, and framework adapters.

Vepr provides an IoC dependency injection container, `ServiceProvider` lifecycle orchestration, Active Record ORM and migrations, authentication, RBAC, caching, schema validation, background job queues, rate limiting, internationalization, mail delivery, file storage, and an extensible CLI console. It integrates with **Next.js** (`@vepr/core/next`), **Hono** (`@vepr/core/hono`), and standalone **Node.js** or **Bun** runtimes (`@vepr/core/server`).

## Ecosystem packages

The monorepo contains the core packages that form the Vepr ecosystem:

| Package                                              | Purpose                                                                                                                                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@vepr/core`](packages/core)                        | Foundation: IoC container, event bus, HTTP abstractions, config service, error handling, in-memory cache/queue/rate-limit, validation, CLI (`./cli`), Next.js adapter (`./next`), and Hono adapter (`./hono`). |
| [`@vepr/cache-redis`](packages/cache-redis)          | Caching driver: Redis/Upstash `ICacheProvider` adapter for `@vepr/core`.                                                                                                              |
| [`@vepr/queue-database`](packages/queue-database)    | Queue driver: SQL database-backed `IJobQueue` adapter and migrations for `@vepr/core`.                                                                                                |
| [`@vepr/queue-redis`](packages/queue-redis)          | Queue driver: Redis-backed `IJobQueue` adapter for `@vepr/core`.                                                                                                                      |
| [`@vepr/orm`](packages/orm)                          | Database: Knex integration, Active Record models, fluent query builder, relationships, cross-dialect migrations, and CLI (`./cli`).                                                   |
| [`@vepr/auth`](packages/auth)                        | Identity: Session hashing, HTTP-only cookies, password hashing (bcrypt), encrypted secrets (AES-GCM), password reset, and verification.                                               |
| [`@vepr/rbac`](packages/rbac)                        | Authorization: Roles, permissions, assignments, and access policies (standalone or integrated with `@vepr/auth`).                                                                     |
| [`@vepr/intl`](packages/intl)                        | Localization: Request-aware locale negotiation, ICU message formatting, and React / Next.js adapters (`./react`, `./react/server`).                                                   |
| [`@vepr/mail`](packages/mail)                        | Mail delivery: Mailer port contracts, recipient normalization, and pluggable transport adapters.                                                                                      |
| [`@vepr/settings`](packages/settings)                | Settings: Persisted database key-value preferences with cache integration and schema management.                                                                                      |
| [`@vepr/storage`](packages/storage)                  | Storage: Unified file storage service, path-traversal security guards, and local/S3 provider contracts.                                                                               |
| [`@vepr/ui`](packages/vepr-ui)                       | UI components: Shared design system, React component library, and theme provider.                                                                                                     |
| [`create-vepr`](packages/create-vepr)                | Scaffolding CLI: Interactive and non-interactive project generator for new Vepr applications (`basic-next` for Next.js, `base-hono` for Hono).                                         |
| [`@vepr/translatable`](packages/vepr-translatable)   | ORM trait: Polymorphic multilingual model attribute translations.                                                                                                                     |
| [`@vepr/taggable`](packages/vepr-taggable)           | ORM trait: Polymorphic tagging with localized tag names and query scopes.                                                                                                             |
| [`@vepr/categorizable`](packages/vepr-categorizable) | ORM trait: Hierarchical polymorphic categorization and nested category trees.                                                                                                         |
| [`@vepr/commentable`](packages/vepr-commentable)     | ORM trait: Polymorphic threaded comments, nested replies, and moderation workflows.                                                                                                   |

## Quickstart

Clone the repository, install dependencies, and start the development servers:

```bash
bun install
bun dev
```

## Common tasks

| Task                                      | Command               |
| ----------------------------------------- | --------------------- |
| Install dependencies                      | `bun install`         |
| Start development servers                 | `bun dev`             |
| Build all packages                        | `bun run build`       |
| Run workspace tests                       | `bun run test`        |
| Check formatting and linter (Biome)       | `bun run check`       |
| Fix formatting automatically (Biome)      | `bun run check:write` |
| Validate documentation links & navigation | `bun run check:docs`  |

## Repository structure

- `apps/` - Deployable applications and web portals.
- `packages/` - Shared framework packages (`@vepr/core`, `@vepr/orm`, `@vepr/auth`, `@vepr/rbac`, and more).
- `templates/` - Starter project templates consumed by `create-vepr` (`basic-next`, `base-hono`).
- `docs/` - Documentation sources:
  - `docs/developer-docs/` - Public developer guides, tutorials, and API references.
  - `docs/maintainer-notes/` - Architecture design, package authoring guidelines, and CI/CD release runbooks.

## Scaffolding a new application

Use `create-vepr` to initialize a new Vepr project with Next.js (`basic-next`):

```bash
# Interactive setup (prompts for project name and template)
bun create vepr my-app

# Using the Next.js App Router template
bun create vepr my-app --template basic-next

# Non-interactive without running package install
bun create vepr my-app --template basic-next --skip-install

# Using a GitHub repository as the template source
bun create vepr my-app --example https://github.com/vepr-lab/vepr/tree/main/templates/basic-next
```

You can also run scaffolding with other package managers (`pnpm create vepr`, `npx create-vepr`, or `yarn create vepr`).

## Documentation

- **Developer documentation:** Full guides, tutorials, and API reference at [https://vepr.eu/docs](https://vepr.eu/docs) or in [`docs/developer-docs/`](docs/developer-docs/).
- **Maintainer and author guide:** For instructions on extending the ecosystem, authoring new `@vepr/*` packages, or managing releases, see [`docs/maintainer-notes/`](docs/maintainer-notes/).
- **Agent guidelines:** Operating rules and conventions for coding agents in [`AGENTS.md`](AGENTS.md).

## Versioning and releases

This monorepo uses [Changesets](https://github.com/changesets/changesets) for semver versioning and release changelogs:

```bash
# Create a changeset for your changes
bun run changeset

# Apply pending changesets and update package versions
bun run version-packages
```

Refer to the [Release & Versioning Runbook](docs/maintainer-notes/release-and-versioning.md) for detailed release automation procedures.

## License

MIT
