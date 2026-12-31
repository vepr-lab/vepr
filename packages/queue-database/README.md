# @vepr/queue-database

SQL database driver (`DatabaseJobQueue`) for the `@vepr/core` background job queue port (`IJobQueue`, `JOB_QUEUE`).

## Installation

```bash
bun add @vepr/queue-database @vepr/core @vepr/orm
```

## Usage

```ts
import { Application } from "@vepr/core";
import { DatabaseServiceProvider } from "@vepr/orm";
import "@vepr/queue-database";

export const app = Application.configure()
  .use(DatabaseServiceProvider)
  .withDatabaseQueue()
  .create();
```

## Migrations

When `autoCreateTables` is `false`, run the bundled migration (`0001_create_queue_tables`) using `@vepr/queue-database/migrations`:

```ts
import { runQueueMigrations } from "@vepr/queue-database/migrations";
```
