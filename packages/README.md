# Vepr framework packages

The `packages/` directory contains the core framework packages, reusable ORM
traits, and official developer tooling of the Vepr ecosystem.

These packages constitute the foundational runtime architecture of Vepr. They
provide low-level infrastructure such as the Inversion of Control (IoC)
container, Active Record ORM, authentication and authorization, ports and
adapters, polymorphic database capabilities, and project scaffolding. Packages in
this directory are versioned and published to npm under the `@vepr/*` scope (as
well as the `create-vepr` CLI).

## Architectural role

The packages in this directory provide domain-agnostic infrastructure for
Vepr applications.

Every framework capability is structured around modular service providers and
typed ports:

- **Service providers:** Packages export subclasses of `ServiceProvider` from
  `@vepr/core`, which register singleton contracts in `register()` and run
  asynchronous startup logic in `boot()`.
- **Ports and adapters:** Core services expose abstract interfaces (such as
  `IMailer`, `IStorageProvider`, and `ICacheProvider`), decoupling domain logic
  from specific third-party libraries and enabling easy mocking in tests.
- **Fluent composition:** Packages extend `ApplicationBuilder` through
  TypeScript module augmentation (`composition.ts`), providing fluent methods
  such as `.withMigrations()`, `.withMail()`, and `.withSettings()` in the
  application composition root.

<!-- prettier-ignore -->
> [!NOTE]
> Core framework packages must remain decoupled from applications. A package
> under `packages/` must never import code from `apps/`.

## Layered architecture and invariants

Packages adhere to a strict unidirectional dependency graph. Lower-level
packages never depend on higher-level layers:

- **Layer 0 (Core foundation):** `@vepr/core` provides the IoC container,
  event dispatcher, configuration service, HTTP abstractions, in-memory cache,
  job queue, rate limiter, schema validation helpers, console CLI (`@vepr/core/cli`),
  and application lifecycle. It has no internal dependencies.
- **Layer 1 (Infrastructure ports and utilities):** `@vepr/orm`,
  `@vepr/cache-redis`, `@vepr/mail`, `@vepr/storage`,
  `@vepr/intl`, `@vepr/queue-database`, and `@vepr/queue-redis` build on
  `@vepr/core` (and `@vepr/orm` where persistence applies).
- **Layer 2 (Persisted services):** `@vepr/settings` coordinates key-value
  configuration preferences using `@vepr/core` and `@vepr/orm`.
- **Layer 3 (Authentication and authorization):** `@vepr/auth` manages user
  identities, password hashing, and sessions, while `@vepr/rbac` provides
  optional role-based access control and permissions.
- **Layer 4 (Presentation and traits):** `@vepr/ui` provides shared React
  components, while polymorphic ORM traits (`@vepr/translatable`,
  `@vepr/taggable`, `@vepr/categorizable`, `@vepr/commentable`) provide vertical
  model capabilities.
- **Developer tooling:** `create-vepr` provides application scaffolding CLI
  workflows for initializing new Next.js (`basic-next`) Vepr projects.

## Package anatomy

Each package in this directory adheres to a consistent directory structure and
packaging standard:

```
packages/<name>/
├── src/
│   ├── index.ts        # Public API, contracts, tokens, and client-safe exports
│   ├── server.ts       # Server-only provider and implementation (optional)
│   ├── provider.ts     # ServiceProvider implementation
│   ├── contracts.ts    # Port interfaces and container tokens
│   └── composition.ts  # Module augmentation for ApplicationBuilder
├── tests/              # Unit and integration test suites
├── dist/               # Compiled ESM outputs and TypeScript declaration files
├── package.json        # Package manifest with subpath exports and dependencies
└── tsconfig.json       # Strict TypeScript configuration
```

### Packaging rules

All packages must follow these repository invariants:

1. **Pure ESM:** Packages target ECMAScript Modules (`"type": "module"`).
2. **Explicit `.js` extensions:** All internal relative imports within `src/`
   must include the explicit `.js` extension to comply with native Node.js ESM
   resolution.
3. **Exact semver dependencies:** Dependencies on other internal `@vepr/*`
   packages must use exact version numbers matching the workspace rather than
   `workspace:*` ranges.

## Development and build commands

You can build and test packages individually or across the entire workspace.

To compile all framework packages:

```bash
bun run build:packages
```

To compile a single package:

```bash
bun --filter '@vepr/core' build
```

To run test suites for all packages:

```bash
bun run test
```

## Related documentation

For detailed guides on creating, publishing, and maintaining framework packages:

- [Authoring Packages Maintainer Notes](../docs/maintainer-notes/authoring-packages.md)
- [Architecture & Ecosystem Design](../docs/maintainer-notes/architecture.md)
- [Testing & QA Runbook](../docs/maintainer-notes/testing-and-qa.md)
- [Release and Versioning Runbook](../docs/maintainer-notes/release-and-versioning.md)
