# Packages

Vepr is organized as a monorepo of focused packages. Each package has its own README with full usage documentation.

## Core

- [@vepr/core](https://github.com/vepr-lab/vepr/tree/main/packages/core) - IoC, events, cache, queue, HTTP, rate-limit, config, CLI, adapters.

## Data

- [@vepr/orm](https://github.com/vepr-lab/vepr/tree/main/packages/orm) - Active Record ORM powered by Knex.

## Domain

- [@vepr/auth](https://github.com/vepr-lab/vepr/tree/main/packages/auth) - Authentication and sessions.
- [@vepr/rbac](https://github.com/vepr-lab/vepr/tree/main/packages/rbac) - Role-based access control.
- [@vepr/mfa](https://github.com/vepr-lab/vepr/tree/main/packages/mfa) - Multi-factor authentication, step-up, policies.

## Services

- [@vepr/mail](https://github.com/vepr-lab/vepr/tree/main/packages/mail) - Mail transport abstraction.
- [@vepr/storage](https://github.com/vepr-lab/vepr/tree/main/packages/storage) - File storage.
- [@vepr/intl](https://github.com/vepr-lab/vepr/tree/main/packages/intl) - Internationalization.
- [@vepr/settings](https://github.com/vepr-lab/vepr/tree/main/packages/settings) - Application settings.

## Drivers

- [@vepr/cache-redis](https://github.com/vepr-lab/vepr/tree/main/packages/cache-redis) - Redis cache driver.
- [@vepr/queue-database](https://github.com/vepr-lab/vepr/tree/main/packages/queue-database) - Database job queue driver.
- [@vepr/queue-redis](https://github.com/vepr-lab/vepr/tree/main/packages/queue-redis) - Redis job queue driver.

## Traits

- @vepr/categorizable, @vepr/commentable, @vepr/taggable, @vepr/translatable - ORM traits.

## UI and tooling

- @vepr/ui - UI component library.
- create-vepr - Scaffolder CLI.
