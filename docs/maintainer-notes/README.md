# Vepr Maintainer and Author Documentation

This directory contains technical architecture documentation, design guidelines,
and operational runbooks for core contributors, package authors, and maintainers
extending the Vepr ecosystem.

If you are building applications *using* Vepr, refer to the user-facing
documentation in [`../developer-docs/`](../developer-docs/). If you are
developing new `@vepr/*` packages, maintaining the
monorepo, or executing releases, start here.

---

## Documentation index

The maintainer documentation is split into six operational guides:

| Guide | Purpose |
|---|---|
| [**Architecture and Ecosystem Design**](./architecture.md) | Monorepo structure, package layers, IoC contracts, ports and adapters, and module augmentation. |
| [**Authoring Packages**](./authoring-packages.md) | Step-by-step guide to creating new `@vepr/*` packages, writing ServiceProviders, exporting subpaths, and registering CLI commands. |
| [**Release, Versioning, and CI/CD**](./release-and-versioning.md) | Versioning with Changesets, dependency alignment rules, the automated `.github/workflows/release.yml` pipeline, and npm release order. |
| [**Testing and QA Runbook**](./testing-and-qa.md) | Container isolation, database connection pool teardown, CLI command testing, and pre-release verification. |
| [**Templates and Scaffolding**](./templates-and-scaffolding.md) | Maintenance of create-vepr, template compilation lifecycle, version injection, and local scaffolding verification. |
| [**Modular ORM Traits**](./orm-traits.md) | Polymorphic ORM trait architecture and schema patterns. |

---

## Core Invariants for Maintainers

Every contributor working on the monorepo must observe these invariants:

1. **Kernel has zero framework dependencies:** `@vepr/core` defines the
   foundation (IoC container, event bus, configuration service, and HTTP
   contracts). It must never depend on database drivers, ORM code,
   authentication, or framework internals outside isolated adapters.
2. **Strict unidirectional dependency graph:** Packages sit in well-defined
   layers. Lower layers never import from higher layers. Cyclic dependencies are
   strictly forbidden and break the release pipeline.
3. **Ports and Adapters (Hexagonal Architecture):** Packages define interfaces
   (ports) for external infrastructure (database, mail, file storage, cache).
   Default adapters are decoupled and swappable in test environments.
4. **No `workspace:*` ranges in published package dependencies:** Packages
   under `packages/` that are published to the npm registry must specify exact
   versions matching the workspace version (for example `"1.0.0"`),
   never `workspace:*`.
5. **Private packages remain private:** Packages with `"private": true`
   are ignored by the release pipeline and must never be pushed to npm.
6. **Architectural invariants:** When modifying package manifests, entry
   points, or dependencies, verify package builds and types with `bun run build:packages`.
