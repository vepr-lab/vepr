# @vepr/settings

`@vepr/settings` provides key-value application settings management with read-through caching and database persistence for Vepr applications. It follows a hexagonal architecture with explicit domain helpers, application ports and use cases, an `@vepr/orm` Active Record repository adapter, and an IoC `ServiceProvider`.

## Key features

- **Read-through caching**: Reads check `@vepr/core`'s `CACHE_PROVIDER` first using deterministic `settings:<key>` cache keys and populate the cache on repository hits.
- **Database persistence**: Stores JSON-serialized settings in a `settings` table backed by the `Setting` Active Record model.
- **Clean port abstraction**: `SettingsService` depends only on `ICacheProvider` (`CACHE_PROVIDER`) and `ISettingsRepository` (`SETTINGS_REPOSITORY`), making custom storage backends straightforward.
- **IoC and `ApplicationBuilder` integration**: Registers `SettingsServiceProvider` and extends `ApplicationBuilder` with `.withSettings(config?)`.
- **Automatic or manual migrations**: Includes the `0001_create_settings_table` migration and runs it automatically during boot when a database connection is initialized (configurable via `autoMigrate` or `SETTINGS_AUTO_MIGRATE`).

## Installation

```bash
bun add @vepr/settings @vepr/core @vepr/orm
```

### Workspace dependencies

`@vepr/settings` depends on:

- `@vepr/core` (`1.0.0`)
- `@vepr/orm` (`1.0.0`)

Make sure `@vepr/orm` is registered or initialized before booting `SettingsServiceProvider` (cache is provided out of the box by `@vepr/core`).

## Package exports

`@vepr/settings` provides the following subpath exports in `package.json`:

| Subpath | Description |
| --- | --- |
| `@vepr/settings` | Core public API: application service, ports, use cases, domain helpers, repository, `SettingsServiceProvider`, and `ApplicationBuilder.withSettings` augmentation. |
| `@vepr/settings/models` | `Setting` Active Record model and `SettingAttributes` interface. |
| `@vepr/settings/migrations` | `settingsMigrations` array and `runSettingsMigrations()`. |

## Configuration and service provider

### Using `ApplicationBuilder`

Importing `@vepr/settings` augments `@vepr/core`'s `ApplicationBuilder` with `.withSettings(config?)` and `VeprConfig` with `settings?: SettingsConfig`:

```ts
import { Application, container } from "@vepr/core";
import "@vepr/orm";
import { SETTINGS_SERVICE } from "@vepr/settings";

const app = Application.configure()
  .withDatabase({ databaseUrl: "dev.sqlite" })
  .withCache()
  .withSettings({ autoMigrate: true })
  .create();

await app.bootstrap();

const settings = await container.resolve(SETTINGS_SERVICE);
await settings.set("site_name", "Vepr Application");
```

### `SettingsConfig`

```ts
export interface SettingsConfig {
  /**
   * Whether to automatically run settings database migrations during SettingsServiceProvider.boot().
   * Defaults to `true` when database connection is initialized.
   */
  autoMigrate?: boolean;
}
```

### `SettingsServiceProvider`

```ts
export class SettingsServiceProvider extends ServiceProvider {
  constructor(container: Container, config?: SettingsConfig);
  register(): void;
  boot(): Promise<void>;
}
```

During `register()`, `SettingsServiceProvider` registers these singletons in the IoC container:

| Token | Implementation |
| --- | --- |
| `SETTINGS_REPOSITORY` (`Symbol.for("vepr:settings:repository")`) | `ActiveRecordSettingsRepository` |
| `SettingsService` | `SettingsService` |
| `SETTINGS_SERVICE` (`Symbol.for("vepr:settings:service")`) | Factory resolving `SettingsService` |

During `boot()`, `SettingsServiceProvider` resolves `autoMigrate` in the following order:

1. `config.autoMigrate` passed to `SettingsServiceProvider` or `.withSettings(config)`.
2. `SETTINGS_AUTO_MIGRATE` from `ConfigService` (if bound) or `process.env.SETTINGS_AUTO_MIGRATE` (`"true"` or `"1"` evaluates to `true`).
3. Defaults to `true`.

If auto-migration is enabled and `isDatabaseInitialized()` returns `true`, `boot()` calls `runSettingsMigrations()`. Any migration error is caught and logged as a warning so boot does not crash.

## Database schema and migrations

The `@vepr/settings/migrations` subpath exports `settingsMigrations` and `runSettingsMigrations()`:

```ts
export const settingsMigrations: Migration[];
export async function runSettingsMigrations(): Promise<void>;
```

`runSettingsMigrations()` executes `runMigrations("settings", settingsMigrations)`.

The `0001_create_settings_table` migration creates the `settings` table:

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `TEXT` | Primary key (auto-generated UUID v4 by `Setting`) |
| `key` | `TEXT` | `NOT NULL`, `UNIQUE` |
| `value` | `JSONB` (or `TEXT` on SQLite) | `NOT NULL` |
| `updated_at` | `TIMESTAMP` | Default `NOW()` / `CURRENT_TIMESTAMP` |

## API reference

### `SettingsService`

`SettingsService` implements `ISettingsService` and is decorated with `@Injectable()`.

```ts
export class SettingsService implements ISettingsService {
  constructor(
    @Inject(CACHE_PROVIDER) cache: ICacheProvider,
    @Inject(SETTINGS_REPOSITORY) repository: ISettingsRepository,
  );

  get<T>(key: string, defaultValue?: T | null): Promise<T | null>;
  has(key: string): Promise<boolean>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
  all(): Promise<Record<string, unknown>>;
}
```

- **`get<T>(key, defaultValue = null)`**: Checks the cache under `settingCacheKey(key)`. If a cached value is not `null`, returns it immediately without querying the repository. Otherwise queries `repository.get<T>(key)`, caches non-null results, and returns `defaultValue` if not found.
- **`has(key)`**: Returns `(await get(key)) !== null`.
- **`set(key, value)`**: Persists the value via `repository.set(key, value)` and updates the cache under `settingCacheKey(key)`.
- **`remove(key)`**: Deletes the setting via `repository.delete(key)` and removes `settingCacheKey(key)` from the cache.
- **`clear()`**: Clears all settings via `repository.clear()` and calls `cache.clear()`.
- **`all()`**: Returns all stored settings as a `Record<string, unknown>` via `repository.all()` (or `{}` if `repository.all` is not implemented).

<!-- prettier-ignore -->
> [!NOTE]
> `clear()` calls `cache.clear()`, which clears the entire `ICacheProvider` instance rather than only `settings:*` keys.

### Ports and IoC tokens

```ts
export interface ISettingsRepository {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
  all?(): Promise<Record<string, unknown>>;
}

export const SETTINGS_REPOSITORY: Token<ISettingsRepository> = Symbol.for(
  "vepr:settings:repository",
);

export interface ISettingsService {
  get<T>(key: string, defaultValue?: T | null): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
  has(key: string): Promise<boolean>;
  all(): Promise<Record<string, unknown>>;
}

export const SETTINGS_SERVICE: Token<ISettingsService> = Symbol.for(
  "vepr:settings:service",
);
```

### Use cases

The underlying application use cases are also exported for direct functional composition:

```ts
export async function getSettingUseCase<T>(
  cache: ICacheProvider,
  repository: ISettingsRepository,
  key: string,
  defaultValue?: T | null,
): Promise<T | null>;

export async function hasSettingUseCase(
  cache: ICacheProvider,
  repository: ISettingsRepository,
  key: string,
): Promise<boolean>;

export async function listSettingsUseCase(
  repository: ISettingsRepository,
): Promise<Record<string, unknown>>;

export async function setSettingUseCase(
  cache: ICacheProvider,
  repository: ISettingsRepository,
  key: string,
  value: unknown,
): Promise<void>;

export async function removeSettingUseCase(
  cache: ICacheProvider,
  repository: ISettingsRepository,
  key: string,
): Promise<void>;

export async function clearSettingsUseCase(
  cache: ICacheProvider,
  repository: ISettingsRepository,
): Promise<void>;
```

### Domain helpers and types

```ts
export interface SettingRecord<T = unknown> {
  id?: string;
  key: string;
  value: T;
  updatedAt?: Date | null;
}

export function settingCacheKey(key: string): string; // returns `settings:${key}`
```

### `Setting` model (`@vepr/settings/models`)

`Setting` extends `@vepr/orm`'s `Model<SettingAttributes>`:

- `table = "settings"`
- `autoUuid = true`
- `timestamps = ["updated_at"]`
- `casts = { value: "json", updatedAt: "datetime", updated_at: "datetime" }`

Static helpers:

```ts
Setting.getValue<T = any>(key: string, defaultValue?: T | null): Promise<T | null>;
Setting.setValue(key: string, value: any): Promise<Setting>;
```

### `ActiveRecordSettingsRepository`

Default `ISettingsRepository` implementation backed by `Setting`:

```ts
export class ActiveRecordSettingsRepository implements ISettingsRepository {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
  all(): Promise<Record<string, unknown>>;
}
```

## Examples

### Standalone usage without `ApplicationBuilder`

```ts
import { MemoryCacheProvider } from "@vepr/core";
import { initDatabase } from "@vepr/orm";
import {
  ActiveRecordSettingsRepository,
  SettingsService,
} from "@vepr/settings";
import { runSettingsMigrations } from "@vepr/settings/migrations";

initDatabase({
  client: "better-sqlite3",
  connection: { filename: ":memory:" },
  useNullAsDefault: true,
});

await runSettingsMigrations();

const cache = new MemoryCacheProvider();
const repository = new ActiveRecordSettingsRepository();
const settings = new SettingsService(cache, repository);

await settings.set("app_config", {
  theme: "dark",
  notifications: true,
  maxItems: 50,
});

const config = await settings.get<{ theme: string }>("app_config");
const locale = await settings.get("locale", "en"); // "en"
const exists = await settings.has("app_config"); // true
const all = await settings.all();

await settings.remove("app_config");
await settings.clear();
```

### Direct Active Record model usage

```ts
import { Setting } from "@vepr/settings/models";

await Setting.setValue("maintenance_mode", false);
const maintenance = await Setting.getValue<boolean>("maintenance_mode", false);
```
