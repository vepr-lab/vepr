# @vepr/orm

`@vepr/orm` is an Eloquent-inspired Active Record ORM for Vepr applications, powered by Knex with `AsyncLocalStorage` transaction propagation, polymorphic relations, attribute casting, soft deletes, scopes, schema migrations, CLI commands, factories, and seeders.

## Key features

- **Active Record `Model`**: Expressive static and instance CRUD API with Proxy-based attribute access, dirty tracking, auto-generated UUID v4 primary keys, timestamps, and JSON serialization with camelCase aliases.
- **Fluent `ModelQueryBuilder`**: Chainable query builder with automatic `camelCase` to `snake_case` column mapping, pagination, relation existence queries (`has`, `whereHas`, `whereDoesntHave`, `withCount`), and Knex fallback delegation.
- **`AsyncLocalStorage` transactions**: Automatic transaction propagation across nested service and model calls via `transaction()`, with optional nested `SAVEPOINT` support.
- **Standard and polymorphic relations**: `HasOne`, `HasMany`, `BelongsTo`, `BelongsToMany`, `MorphOne`, `MorphMany`, `MorphTo`, `MorphToMany`, and `MorphedByMany` with N+1-free eager loading (`with("posts.comments")`) and `MorphMap`.
- **Scopes, casts, and mass assignment**: Local scopes, class-based and callback global scopes, built-in attribute casts, `fillable` / `guarded` protection, and `hidden` serialization filtering.
- **Soft deletes and lifecycle events**: `softDeletes` support (`withTrashed`, `onlyTrashed`, `restore`, `forceDelete`) and model lifecycle hooks integrated with `@vepr/core`'s `EventDispatcher`.
- **Dialect-aware migrations and CLI**: `Schema`, `Blueprint`, `ColumnBuilder`, `runMigrations`, `rollbackMigrations`, `generateMigration`, and `vepr` CLI commands (`make:migration`, `migrate`, `migrate:status`, `migrate:rollback`).
- **Factories and seeders**: `Factory`, `defineFactory`, `Seeder`, and `runSeeders`.

## Installation

```bash
bun add @vepr/orm @vepr/core
```

If you use PostgreSQL, install `pg` (marked as an optional peer dependency):

```bash
bun add pg
```

### Dependencies

- **Runtime dependencies**: `@vepr/core`, `better-sqlite3`, `knex`
- **Optional peer dependencies**: `pg` (`^8.16.3`)

## Package exports

`@vepr/orm` provides the following entry points in `package.json`:

| Subpath | Description |
| --- | --- |
| `@vepr/orm` | Complete public API: `knex`, `Knex` type, connection helpers, `transaction`, `Model`, `ModelQueryBuilder`, relations, scopes, casts, migrations, schema builder, providers, `ApplicationBuilder` augmentations, factories, and seeders. |
| `@vepr/orm/migrations` | `generateMigration`, `runMigrations`, `rollbackMigrations`, `Schema`, `Blueprint`, `ColumnBuilder`, `sql`, and migration types. |
| `@vepr/orm/relations` | `Relation`, `HasOne`, `HasMany`, `BelongsTo`, `BelongsToMany`, `MorphOne`, `MorphMany`, `MorphTo`, `MorphToMany`, `MorphedByMany`, `MorphMap`, and `eagerLoadRelations`. |

## Connection and configuration

### Direct initialization

Initialize Knex globally with `initDatabase(config)` or register an existing Knex instance with `setKnex(instance)`:

```ts
import { initDatabase } from "@vepr/orm";

initDatabase({
  client: "better-sqlite3",
  connection: { filename: ":memory:" },
  useNullAsDefault: true,
});
```

`DatabaseConfig` extends `Knex.Config` with an optional `driver` alias:

```ts
export interface DatabaseConfig extends Knex.Config {
  driver?: "postgres" | "sqlite" | "mysql";
}
```

- `driver: "postgres"` maps to client `"pg"`.
- `driver: "sqlite"` maps to client `"better-sqlite3"`.
- `driver: "mysql"` maps to client `"mysql2"`.
- `useNullAsDefault` defaults to `true`.

### `ApplicationBuilder` and `DatabaseServiceProvider`

Importing `@vepr/orm` augments `@vepr/core`'s `ApplicationBuilder` with `.withDatabase(config?)` and `.withMigrations(migrations)`:

```ts
import { Application } from "@vepr/core";
import "@vepr/orm";
import { appMigrations } from "./migrations/index.js";

const app = Application.configure()
  .withDatabase({ databaseUrl: process.env.DATABASE_URL })
  .withMigrations(appMigrations)
  .create();

await app.bootstrap();
```

`DatabaseProviderConfig`:

```ts
export interface DatabaseProviderConfig {
  databaseUrl?: string;
  config?: DatabaseConfig;
}
```

When `config.config` is omitted, `DatabaseServiceProvider.boot()` resolves the connection string from:

1. `config.databaseUrl`
2. `ConfigService.get("DATABASE_URL")`
3. `process.env.DATABASE_URL`
4. `process.env.DATABASE_FILE`
5. Fallback `"dev.sqlite"`

`isSqliteDatabase(url)` treats URLs starting with `sqlite:` or `file:`, or ending with `.sqlite` or `.db`, as SQLite (`better-sqlite3`); all other URLs use PostgreSQL (`pg`).

`DatabaseServiceProvider` also:

- Registers the Knex instance under `DATABASE` (`Symbol.for("vepr:kernel:database")`) and `"Knex"`.
- Auto-wires `EVENT_BUS` or `"EventDispatcher"` from the container via `setDatabaseEventDispatcher()`.
- Destroys the Knex pool during `shutdown()`.

### SQLite and PostgreSQL connection helpers

- **`resolveSqliteFilename(filename)`**: Strips `sqlite:` / `file:` prefixes, creates parent directories on Node.js, and redirects non-`:memory:` paths to `/tmp/<basename>` in serverless environments (`VERCEL === "1"`, `AWS_LAMBDA_FUNCTION_NAME`, or `LAMBDA_TASK_ROOT`).
- **`resolvePostgresSslConfig(options)`**: Resolves PostgreSQL TLS configuration from `databaseUrl`, `isProd`, `rejectUnauthorizedEnv` (`DATABASE_SSL_REJECT_UNAUTHORIZED`), and `caCert` (`DATABASE_SSL_CA`). Disables SSL when `sslmode=disable` is present; enables SSL in production or when `sslmode=require`, `ssl=true`, or `sslmode=no-verify` is present.
- **`getKnex()`**: Returns the active `AsyncLocalStorage` transaction if inside `transaction()`, or the global Knex instance. Throws `DatabaseError.Internal` if uninitialized.
- **`isDatabaseInitialized()`**: Returns `true` if a global Knex instance or active transaction exists.
- **`dbClient`**: Dynamic `Proxy` around `getKnex()` supporting both `dbClient("users").where(...)` and `dbClient.raw(...)`.
- **`toSnakeCase(str)` / `toCamelCase(str)`**: Case conversion utilities; `toSnakeCase` preserves dotted table prefixes (for example `"users.firstName"` becomes `"users.first_name"`).

## Transactions

`transaction(callback, options?)` runs `callback` inside an `AsyncLocalStorage` context (`transactionStorage`) so every `Model`, `ModelQueryBuilder`, and `dbClient` call automatically uses the active transaction without passing `trx` explicitly.

```ts
import { transaction } from "@vepr/orm";

await transaction(async (trx) => {
  const user = await User.create({ name: "Alice" });

  // Nested call with savepoint: true creates a SAVEPOINT
  try {
    await transaction(
      async () => {
        await AuditLog.create({ userId: user.id, action: "init" });
        throw new Error("Simulated inner failure");
      },
      { savepoint: true },
    );
  } catch {
    // Outer transaction remains intact and commits
  }
});
```

- `TransactionOptions`: `{ savepoint?: boolean }` (defaults to `false`, reusing the outer transaction).
- `getActiveTransaction()`: Returns the current `Knex.Transaction | undefined`.
- `Model.transaction(callback)`: Static convenience wrapper around `transaction()`.

## Models and Active Record API

### Defining a model

```ts
import { Model, type CastType } from "@vepr/orm";

export interface UserAttributes {
  id?: string;
  name: string;
  email: string;
  isActive?: boolean;
  meta?: Record<string, unknown>;
  passwordHash?: string;
  createdAt?: Date;
  updatedAt?: Date;
  deletedAt?: Date | null;
}

export class User extends Model<UserAttributes> {
  static override table = "users";
  static override primaryKey = "id";
  static override autoUuid = true;
  static override timestamps: boolean | string[] = true;
  static override softDeletes = true;
  static override deletedAtColumn = "deleted_at";
  static override hidden = ["password_hash"];
  static override fillable = ["name", "email", "is_active", "meta"];
  static override guarded: string[] = [];
  static override casts: Record<string, CastType> = {
    isActive: "boolean",
    meta: "json",
  };
}
```

### Static configuration properties

| Property | Default | Description |
| --- | --- | --- |
| `table` | - | Database table name (required). |
| `morphAlias` | `undefined` | Optional polymorphic morph alias used by `MorphMap`. |
| `primaryKey` | `"id"` | Primary key column name. |
| `autoUuid` | `true` | Automatically generates a UUID v4 for `primaryKey` on insert when not provided. |
| `timestamps` | `true` | `true` for `created_at` and `updated_at`, `false` to disable, or an array such as `["created_at"]`. |
| `casts` | `{}` | Dictionary mapping attribute names to `CastType`. |
| `softDeletes` | `false` | Enables soft deletes instead of physical row deletion. |
| `deletedAtColumn` | `"deleted_at"` | Column name used for soft delete timestamps. |
| `hidden` | `[]` | Attribute names excluded from `toJSON()` output (both snake_case and camelCase). |
| `fillable` | `[]` | Allowlist of mass-assignable attributes. When non-empty, only listed attributes are filled. |
| `guarded` | `[]` | Blocklist of mass-assignable attributes. `"*"` blocks all mass assignment. |
| `globalScopes` | `{}` | Dictionary of registered `GlobalScope` entries. |

### Static model methods

- `Model.query<M>()` - Returns a new `ModelQueryBuilder<M>`.
- `Model.withTrashed<M>()` / `Model.onlyTrashed<M>()` - Starts a query including or restricting to soft-deleted rows.
- `Model.find<M>(id)` / `Model.findOrFail<M>(id)` - Finds by primary key or throws `DatabaseError.Internal`.
- `Model.all<M>()` - Returns all records.
- `Model.count<M>(column = "*")` - Counts records.
- `Model.where<M>(column, operator?, value?)` - Starts a filtered query.
- `Model.create<M>(attributes)` - Instantiates, mass-assigns (`fill`), and saves a new model.
- `Model.forceCreate<M>(attributes)` - Instantiates, bypasses mass-assignment checks (`forceFill`), and saves.
- `Model.firstOrCreate<M>(attributes, values?)` - Finds matching record or creates and saves one.
- `Model.firstOrNew<M>(attributes, values?)` - Finds matching record or instantiates an unsaved one.
- `Model.updateOrCreate<M>(attributes, values?)` - Updates matching record or creates a new one.
- `Model.has<M>(relation, operator = ">=", count = 1)` - Queries relation count existence.
- `Model.whereHas<M>(relation, callback?)` / `Model.whereDoesntHave<M>(relation, callback?)` - Queries relation existence or absence.
- `Model.withCount<M>(...relations)` - Adds `{relation}_count` subquery columns.
- `Model.scope<M>(name, ...args)` - Applies a local scope on a new query builder.
- `Model.withoutGlobalScope<M>(scope)` / `Model.withoutGlobalScopes<M>(scopes?)` - Excludes global scopes.
- `Model.addGlobalScope(name, scope)` / `Model.hasGlobalScope(name)` - Registers or checks a global scope.
- `Model.factory(count?)` - Instantiates a registered or `newFactory()` model factory.
- `Model.destroy(id)` / `Model.forceDestroy(id)` / `Model.restore(id)` - Deletes, permanently deletes, or restores by primary key.
- `Model.transaction(callback)` - Runs `callback` in a transaction.

### Instance methods

- `fill(attributes)` / `forceFill(attributes)` / `isFillable(key)` - Mass assignment helpers (`isAttributeFillable`).
- `getAttribute(key)` / `setAttribute(key, value)` - Reads or sets attributes with snake_case/camelCase lookup and casting.
- `isDirty(key?)` - Checks if any attribute (or a specific key) differs from `_original`.
- `save()` - Inserts (`isNew === true`) or updates dirty columns (`isNew === false`).
- `update(attributes)` - Calls `fill(attributes)` then `save()`.
- `delete()` / `forceDelete()` / `restore()` - Soft-deletes (when `softDeletes = true`), hard-deletes, or restores a soft-deleted instance.
- `trashed()` / `isTrashed()` - Returns `true` when the soft-delete column is non-null.
- `refresh()` - Reloads attributes from the database.
- `getRelation<R>(name)` / `setRelation(name, value)` / `getRelationDefinition(name)` - Accesses or sets loaded relations.
- `toJSON()` - Serializes attributes (with camelCase aliases), loaded relations, and strips `hidden` fields via `serializeModelToJson`.

### Attribute casts

Supported `CastType` values:

- `"string"` - Converts values with `String(value)`.
- `"number"` - Converts values with `Number(value)` (falls back to original if `NaN`).
- `"boolean"` - Converts `1`, `"1"`, `true`, `"true"` to `true`; serializes to `1`/`0` on SQLite and `boolean` on other drivers.
- `"json"` - Parses JSON strings on hydration and serializes values with `JSON.stringify` for storage.
- `"datetime"` / `"date"` - Converts values to `Date` instances on hydration and ISO strings on SQLite storage.

`castAttribute(value, type)` and `serializeForStorage(value, type, clientType?)` are also exported directly.

## Query builder (`ModelQueryBuilder`)

Every `Model` query returns a `ModelQueryBuilder<M>` wrapped in a `Proxy` that resolves local `scope*` methods and forwards unknown methods to the underlying Knex query builder.

### Filtering, ordering, and joins

- `where(column, operator?, value?)` / `orWhere(column, operator?, value?)` (supports column name, object map, or Knex callback)
- `whereIn(column, values)` / `whereNotIn(column, values)`
- `whereNull(column)` / `whereNotNull(column)`
- `whereBetween(column, [min, max])`
- `whereLike(column, pattern)` / `whereILike(column, pattern)`
- `select(...columns)` / `distinct(...columns)`
- `orderBy(column, direction = "asc")` / `latest(column = "created_at")` / `oldest(column = "created_at")`
- `limit(count)` / `take(count)` / `offset(count)` / `skip(count)`
- `groupBy(...columns)` / `having(column, operatorOrValue?, value?)`
- `join(table, first, operatorOrSecond, second?)` / `leftJoin(table, first, operatorOrSecond, second?)`

### Execution and aggregates

- `get()` - Executes query, hydrates `Model` instances, and runs `eagerLoadRelations` if `.with(...)` was called.
- `first()` / `firstOrFail()`
- `find(id)` / `findOrFail(id)`
- `firstOrNew(attributes, values?)` / `firstOrCreate(attributes, values?)` / `updateOrCreate(attributes, values?)`
- `count(column = "*")` / `exists()` / `pluck(column)`
- `paginate(page = 1, perPage = 15)` - Returns `PaginationResult<M> & { page: number }` (`data`, `total`, `page`, `currentPage`, `perPage`, `lastPage`).
- `update(attributes)` / `delete()` / `forceDelete()` / `restore()`
- `increment(column, amount = 1)` / `decrement(column, amount = 1)`
- `toKnex()` / `toSQL()`

## Scopes

### Local scopes

Define methods prefixed with `scope` on your model (instance or static) and call them by their unprefixed camelCase name on the query builder or via `.scope()`:

```ts
class Post extends Model {
  static override table = "posts";

  scopePublished(query: ModelQueryBuilder<Post>) {
    query.where("status", "published");
  }

  scopePopular(query: ModelQueryBuilder<Post>, minViews = 100) {
    query.where("views", ">=", minViews);
  }
}

const posts = await Post.query().published().popular(500).get();
const same = await Post.scope("published").get();
```

### Global scopes

Register callback or class-based global scopes with `Model.addGlobalScope(name, scope)`:

```ts
import type { GlobalScope, Scope } from "@vepr/orm";

class TenantScope implements Scope<Post> {
  apply(builder: ModelQueryBuilder<Post>) {
    builder.where("tenant_id", currentTenantId);
  }
}

Post.addGlobalScope("tenant", new TenantScope());
// Or as a callback:
Post.addGlobalScope("active", (builder) => builder.where("is_active", true));

// Bypass specific or all global scopes:
await Post.withoutGlobalScope("tenant").get();
await Post.withoutGlobalScopes().get();
```

Passing `"softDeletes"` or `"softDelete"` to `withoutGlobalScope()` automatically enables `withTrashed()`.

## Relations

Define relation methods on your `Model` subclasses and eager-load them with `.with(...)` (supporting nested dot notation such as `.with("posts.comments")`).

### Standard relations

- **`hasOne(related, foreignKey?, localKey?)`** → `HasOne<Parent, Related>` (`query()`, `get()`, `match()`)
- **`hasMany(related, foreignKey?, localKey?)`** → `HasMany<Parent, Related>` (`query()`, `get()`, `create(attributes?)`, `match()`)
- **`belongsTo(related, foreignKey?, ownerKey?)`** → `BelongsTo<Parent, Related>` (`query()`, `get()`, `match()`)
- **`belongsToMany(related, pivotTable, foreignPivotKey?, relatedPivotKey?, localKey?, relatedKey?)`** → `BelongsToMany<Parent, Related>` (`query()`, `get()`, `attach(relatedId, extraAttributes?)`, `detach(relatedId?)`, `match()`)

### Polymorphic relations and `MorphMap`

Register short morph type aliases with `MorphMap.register()` or `static morphAlias` on a model:

```ts
import { MorphMap } from "@vepr/orm";

MorphMap.register({
  post: Post,
  video: Video,
});
```

`MorphMap` provides `register(map)`, `getModel(aliasOrName)`, `getMorphAlias(modelClassOrInstance)`, and `clear()`.

Polymorphic relation builders on `Model`:

- **`morphOne(related, name, type?, id?, localKey?)`** → `MorphOne` (`query()`, `get()`, `create()`, `match()`)
- **`morphMany(related, name, type?, id?, localKey?)`** → `MorphMany` (`query()`, `get()`, `create()`, `match()`)
- **`morphTo(name?, type?, id?)`** → `MorphTo` (`resolveModel()`, `query()`, `get()`, `match()`)
- **`morphToMany(related, name, pivotTable?, foreignPivotKey?, relatedPivotKey?, parentKey?, relatedKey?)`** → `MorphToMany` (`query()`, `get()`, `attach()`, `detach()`, `sync(ids)`, `match()`)
- **`morphedByMany(related, name, pivotTable?, foreignPivotKey?, relatedPivotKey?, parentKey?, relatedKey?)`** → `MorphedByMany` (`query()`, `get()`, `attach()`, `detach()`, `sync(ids)`, `match()`)

### Relation existence and counts

- `has(relation, operator = ">=", count = 1, boolean = "and", callback?)` / `orHas(...)`
- `whereHas(relation, callback?)` / `orWhereHas(relation, callback?)`
- `whereDoesntHave(relation, callback?)` / `orWhereDoesntHave(relation, callback?)` (aliases: `doesntHave`, `orDoesntHave`)
- `withCount(...relations)` - Adds `{snake_case_relation}_count` attributes (automatically cast to `"number"`).

## Creating ORM traits

Reusable vertical features (such as `@vepr/translatable`, `@vepr/taggable`, `@vepr/categorizable`, and `@vepr/commentable`) are built on `@vepr/orm` using TypeScript mixins, polymorphic relations, and custom `ModelQueryBuilder` subclasses:

1. **Define a polymorphic migration** with `<morph>_type` (`string`), `<morph>_id` (`uuid` or `string`), and a compound index on `["<morph>_type", "<morph>_id"]` (plus `MorphMap.register(...)` when using short morph aliases).
2. **Extend `ModelQueryBuilder`** with trait-specific query methods (for example, `withMyFeature()` or `whereMyFeature(...)`), and override `static override query()` on the mixed class to return your custom builder.
3. **Export a mixin function and optional base class**:

```ts
import {
  Model,
  ModelQueryBuilder,
  type MorphMany,
} from "@vepr/orm";

export type Constructor<T = object> = new (...args: any[]) => T;

export class Note extends Model {
  static override table = "notes";
}

export class NoteableQueryBuilder<
  M extends Model = Model,
> extends ModelQueryBuilder<M> {
  withNotes() {
    return this.with("notes");
  }
}

export function Noteable<TBase extends Constructor<Model>>(Base: TBase) {
  return class extends Base {
    static override query<M extends Model>(this: {
      new (...args: any[]): M;
      table: string;
    }): NoteableQueryBuilder<M> {
      return new NoteableQueryBuilder<M>(this);
    }

    notes(): MorphMany<this, Note> {
      return (this as any).morphMany(Note, "noteable");
    }
  };
}
```

Models can compose multiple traits on a single class by chaining mixins (for example, combining `@vepr/translatable`, `@vepr/taggable`, and `@vepr/commentable`):

```ts
import { Model } from "@vepr/orm";
import { Categorizable } from "@vepr/categorizable";
import { Commentable } from "@vepr/commentable";
import { Taggable } from "@vepr/taggable";
import { Translatable } from "@vepr/translatable";

class BaseArticle extends Model {
  static override table = "articles";
}

export class Article extends Commentable(
  Taggable(Categorizable(Translatable(BaseArticle))),
) {
  static translatable = ["title", "content"];
}
```

## Model events and lifecycle hooks

Models emit lifecycle events during `save()`, `delete()`, `forceDelete()`, and `restore()`.

| Event | Instance hook method names |
| --- | --- |
| `saving` | `saving()` or `beforeSave()` |
| `saved` | `saved()` or `afterSave()` |
| `creating` | `creating()` or `beforeCreate()` |
| `created` | `created()` or `afterCreate()` |
| `updating` | `updating()` or `beforeUpdate()` |
| `updated` | `updated()` or `afterUpdate()` |
| `deleting` | `deleting()` or `beforeDelete()` |
| `deleted` | `deleted()` or `afterDelete()` |
| `restoring` | `restoring()` or `beforeRestore()` |
| `restored` | `restored()` or `afterRestore()` |

Returning `false` from any pre-hook (`saving`, `creating`, `updating`, `deleting`, `restoring`) cancels the operation.

When `setDatabaseEventDispatcher(dispatcher)` is configured (done automatically by `DatabaseServiceProvider` when `EVENT_BUS` or `"EventDispatcher"` is bound), each event also publishes to:

- `model:${event}:${tableName}`
- `model:${event}`

Payload shape: `{ model, event, table }`.

## Migrations and schema builder

Import migration utilities from `@vepr/orm` or `@vepr/orm/migrations`.

### Writing a migration

```ts
import type { Migration, Schema } from "@vepr/orm";

export const createPostsTable: Migration = {
  name: "20261014120000_create_posts_table",
  async up(_db, schema: Schema) {
    await schema.createTable("posts", (table) => {
      table.uuid("id").primaryKey();
      table.text("title").notNull();
      table.text("body");
      table.uuid("user_id").notNull().references("users", "id").onDelete("CASCADE");
      table.boolean("published").default(false).notNull();
      table.timestamps();
      table.softDeletes();
    });
  },
  async down(_db, schema: Schema) {
    await schema.dropTableIfExists("posts");
  },
};
```

### Running and rolling back migrations

- **`runMigrations(scope, migrations)`**: Ensures the `migrations` table exists (`id`, `name`, `batch`, `executed_at`, `scope`), acquires a PostgreSQL transaction advisory lock (`pg_advisory_xact_lock(123456)`), runs pending migrations in a transaction, and returns `MigrationRunResult` (`{ scope, ran, batch? }`).
- **`rollbackMigrations(scope, migrations)`**: Rolls back the latest batch for `scope` in reverse execution order by calling each migration's `down()` and removing its row from `migrations`, returning `MigrationRollbackResult` (`{ scope, rolledBack }`).
- **`generateMigration(name, targetDir?)`**: Writes a timestamped migration file (`YYYYMMDDHHmmss_<name>.ts`) and regenerates `index.ts` in `targetDir` (defaults to `<cwd>/migrations`), returning `GeneratedMigration` (`{ fileName, filePath }`).

### `Schema`, `Blueprint`, and `ColumnBuilder`

- **`Schema`**: `getDialect()` (`"postgres" | "sqlite" | "mysql"`), `knex`, `hasTable(name)`, `hasColumn(tableName, columnName)`, `dropColumn(tableName, columnName)`, `createTable(name, callback)`, `table(name, callback)`, `dropTable(name)`, `dropTableIfExists(name)`, `createEnum(name, values)`, `dropEnum(name)`, `raw(query)`.
- **`Blueprint`**: `id(name = "id")`, `uuid(name = "id")`, `increments(name)`, `text(name)`, `varchar(name, length = 255)`, `string(name, length = 255)`, `integer(name)`, `smallint(name)`, `bigint(name)`, `boolean(name)`, `timestamp(name, precision?)`, `timestamptz(name, precision?)`, `timestamps()`, `softDeletes(name = "deleted_at")`, `date(name)`, `json(name)`, `jsonb(name)`, `bytea(name)`, `blob(name)`, `decimal(name, precision?, scale?)`, `float(name)`, `double(name)`, `custom(type, name)`, `unique(columns)`, `primary(columns)`.
- **`ColumnBuilder`**: `notNull()`, `primaryKey()`, `unique()`, `default(value)`, `defaultNow()`, `defaultFn(fn)`, `references(table, column = "id")`, `onDelete(action)`, `onUpdate(action)`.
- **`sql`**: Tagged template helper (`sql\`SELECT 1\`` and `sql.raw(str)`).

### `MigrationServiceProvider` and CLI commands

Registering `MigrationServiceProvider` (or calling `.withMigrations(appMigrations)` on `ApplicationBuilder`) binds `APP_MIGRATIONS` (`Symbol.for("vepr:kernel:app-migrations")`) and `"AppMigrations"` and automatically runs pending `"app"` migrations during `boot()` when `process.env.VEPR_CLI !== "1"`. To expose the four `@vepr/core/cli` migration commands without bundling CLI code into web runtimes, register `MigrationCliServiceProvider` (or `.withMigrationCli()`) from `@vepr/orm/cli`:

| Command | Signature | Description |
| --- | --- | --- |
| `make:migration` | `make:migration {name} {--dir=path}` | Scaffolds a timestamped migration and regenerates `index.ts` (default dir: `migrations`). |
| `migrate` | `migrate {--scope=app}` | Applies all pending migrations for the scope in a single batch. |
| `migrate:status` | `migrate:status {--scope=app}` | Displays a table of `Ran` and `Pending` migrations for the scope. |
| `migrate:rollback` | `migrate:rollback {--scope=app}` | Rolls back the latest batch of migrations for the scope. |

<!-- prettier-ignore -->
> [!IMPORTANT]
> In `production` or `prod` environments, `migrate` and `migrate:rollback` prompt for confirmation before modifying the database. Pass `--force` for unattended runs; `--no-interaction` without `--force` cancels the command safely.

## Seeding and factories

### Model factories

Define factories with `defineFactory(ModelClass, definitionFn)` or by subclassing `Factory<M>`:

```ts
import { Factory, defineFactory } from "@vepr/orm";

const UserFactory = defineFactory(User, () => ({
  name: "Test User",
  email: `user-${Math.random().toString(36).slice(2)}@example.com`,
  isActive: true,
}));

Factory.register(User, UserFactory);

// Create 3 persisted users with a state override and sequential values
const users = await User.factory(3)
  .state({ isActive: false })
  .sequence({ name: "Alice" }, { name: "Bob" })
  .create();
```

`Factory` methods:

- `Factory.register(modelClass, factoryOrFactoryFn)` / `Factory.getForModel(modelClass)`
- `count(amount)` / `state(override)` / `sequence(...items)`
- `raw(override?, index?)` / `makeOne(override?, index?)` / `make(override?)` / `createOne(override?, index?)` / `create(override?)`

### Seeders

```ts
import { Seeder, runSeeders } from "@vepr/orm";

class DatabaseSeeder extends Seeder {
  async run(): Promise<void> {
    await UserFactory.create({ name: "Admin", email: "admin@example.com" });
    await this.call([PostSeeder]);
  }
}

await runSeeders(DatabaseSeeder, { inTransaction: true });
```

## Errors

`@vepr/orm` exports `DatabaseError` (extending `Error` with `readonly code: string`):

- `DatabaseError.NotFound(message = "Record not found")` (`code = "NOT_FOUND"`)
- `DatabaseError.Internal(message = "Internal database error")` (`code = "INTERNAL_ERROR"`)
- `DatabaseError.QueryFailed(message)` (`code = "QUERY_FAILED"`)

## End-to-end example

```ts
import {
  Model,
  MorphMap,
  initDatabase,
  runMigrations,
  transaction,
  type Migration,
  type Schema,
} from "@vepr/orm";

class User extends Model {
  static override table = "users";
  static override fillable = ["name", "email"];

  posts() {
    return this.hasMany(Post, "user_id");
  }
}

class Post extends Model {
  static override table = "posts";
  static override fillable = ["user_id", "title"];

  author() {
    return this.belongsTo(User, "user_id");
  }
}

MorphMap.register({ user: User, post: Post });

const initialMigration: Migration = {
  name: "0001_init",
  async up(_db, schema: Schema) {
    await schema.createTable("users", (t) => {
      t.uuid("id").primaryKey();
      t.text("name").notNull();
      t.text("email").notNull().unique();
      t.timestamps();
    });
    await schema.createTable("posts", (t) => {
      t.uuid("id").primaryKey();
      t.uuid("user_id").notNull().references("users", "id").onDelete("CASCADE");
      t.text("title").notNull();
      t.timestamps();
    });
  },
};

initDatabase({
  client: "better-sqlite3",
  connection: { filename: ":memory:" },
});

await runMigrations("app", [initialMigration]);

await transaction(async () => {
  const user = await User.create({ name: "Ada", email: "ada@example.com" });
  await user.posts().create({ title: "Hello Vepr ORM" });
});

const loaded = await User.query().with("posts").withCount("posts").firstOrFail();
console.log(loaded.toJSON());
```
