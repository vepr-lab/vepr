# @vepr/translatable

Polymorphic multilingual model translations for Vepr ORM. `@vepr/translatable` stores translated attributes in a shared polymorphic `translations` table and resolves values automatically for the active locale with fallback support.

## Key features

- **Mixin and base class API**: Extend `TranslatableModel` directly or compose `Translatable(Base)` with existing `Model` subclasses.
- **Automatic attribute interception**: Reading or setting fields listed in `static translatable` resolves or stages translations for the active locale.
- **Multi-locale assignment**: Pass a locale dictionary to `setAttribute`, `setTranslations`, or `fillTranslations` to stage multiple languages at once.
- **Lifecycle persistence**: `saved()` and `deleted()` hooks automatically persist staged translations and clean up deleted model records.
- **Locale manager with async context**: Manage global, default, and fallback locales, register custom resolvers, or scope execution with `AsyncLocalStorage` via `withLocale`.
- **Query builder scopes**: Filter and sort models by translated fields using `whereTranslation`, `whereTranslationLike`, `whereTranslationIn`, `orWhereTranslation`, `orWhereTranslationLike`, and `orderByTranslation`.
- **Automatic eager loading**: `TranslatableModel.query()` and `Translatable(Base).query()` eager load the `translations` relation by default, with `withoutTranslations()` to opt out.

## Installation and dependencies

Install `@vepr/translatable` alongside `@vepr/orm`:

```bash
bun add @vepr/translatable @vepr/orm
```

### Dependencies

| Package | Version | Notes |
| --- | --- | --- |
| `@vepr/orm` | `1.0.0` | Required ORM base classes, relations, and `MorphMap` |

## Package exports

`@vepr/translatable` exposes two entry points in `package.json`:

| Subpath | Description |
| --- | --- |
| `@vepr/translatable` | Exports `TranslatableModel`, `Translatable`, `TranslatableQueryBuilder`, `Translation`, locale manager helpers, and migrations |
| `@vepr/translatable/migrations` | Exports `createTranslationsTable`, `migrations`, and `translatableMigrations` |

## Setup and migrations

Run the package migration to create the shared `translations` table:

```ts
import { migrations as translatableMigrations } from "@vepr/translatable/migrations";
```

The `20260906000000_create_translations_table` migration creates the `translations` table with the following schema:

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `translatable_type` | `text` | Not null |
| `translatable_id` | `text` | Not null |
| `locale` | `varchar(10)` | Not null |
| `key` | `varchar(100)` | Not null |
| `value` | `text` | Nullable |
| `created_at` | `timestamp` | Managed by `timestamps()` |
| `updated_at` | `timestamp` | Managed by `timestamps()` |

Indexes and constraints:

- Unique constraint on `(translatable_type, translatable_id, locale, key)`
- Index `idx_translations_lookup` on `(translatable_type, translatable_id, locale)`
- Index `idx_translations_key_locale` on `(locale, key)`

<!-- prettier-ignore -->
> [!NOTE]
> The `down()` function in `20260906000000_create_translations_table` intentionally leaves the `translations` table intact on rollback because multiple independent plugins share it.

## API reference

### `TranslatableModel` and `Translatable`

Both `TranslatableModel` (extends `Model`) and the `Translatable(Base)` mixin provide the `ITranslatableModel` interface. Declare translatable fields on the model class using `static translatable: string[]`.

#### Static properties and methods

| Member | Signature | Description |
| --- | --- | --- |
| `translatable` | `static translatable: string[]` | List of attribute keys stored in the `translations` table |
| `query()` | `static query<M extends Model>(): TranslatableQueryBuilder<M>` | Returns a `TranslatableQueryBuilder` with `translations` eager loading enabled |

#### Instance methods

| Method | Signature | Description |
| --- | --- | --- |
| `translations()` | `translations()` | Defines the `morphMany(Translation, "translatable")` relation |
| `getTranslation()` | `getTranslation(field: string, locale?: string, fallback = true): string \| null` | Reads a translated field from staged or cached values, falling back to `getFallbackLocale()`, `getDefaultLocale()`, and the physical table column when `fallback` is `true` |
| `setTranslation()` | `setTranslation(field: string, locale: string, value: string \| null \| undefined): this` | Stages and caches a translation value for `field` and `locale` |
| `getTranslations()` | `getTranslations(field?: string)` | Returns `{ [locale]: value }` for a single `field`, or `{ [field]: { [locale]: value } }` for all `static translatable` fields |
| `setTranslations()` | `setTranslations(field: string, translations: Record<string, string \| null \| undefined>): this` | Stages multiple locale values for a single `field` |
| `fillTranslations()` | `fillTranslations(translations: Record<string, any>): this` | Stages translations from either `{ [field]: { [locale]: value } }` or `{ [locale]: { [field]: value } }` |
| `loadTranslations()` | `loadTranslations(locales?: string[]): Promise<this>` | Queries the database for this model's translations (optionally filtered by `locales`) and populates the cache |
| `saveTranslations()` | `saveTranslations(): Promise<void>` | Persists all staged translations via `Translation.query().updateOrCreate(...)`, or deletes rows when staged value is `null` or `undefined` |
| `deleteTranslations()` | `deleteTranslations(): Promise<void>` | Force-deletes all `Translation` rows for this model and clears staged/cached entries |
| `saved()` | `saved(): Promise<void>` | Lifecycle hook that calls `saveTranslations()` |
| `deleted()` | `deleted(): Promise<void>` | Lifecycle hook that calls `deleteTranslations()` |
| `getAttribute()` | `getAttribute(key: string): any` | Returns `getTranslation(key)` when `key` is in `static translatable` |
| `setAttribute()` | `setAttribute(key: string, value: any): this` | Stages `setTranslations(key, value)` if `value` is a plain object, or `setTranslation(key, getLocale(), value)` otherwise |
| `toJSON()` | `toJSON(): Record<string, any>` | Merges `getTranslation(field)` for every field in `static translatable` into the serialized object |

### `TranslatableQueryBuilder`

Extends `ModelQueryBuilder<M>` and calls `withTranslations()` in its constructor.

| Method | Signature | Description |
| --- | --- | --- |
| `whereTranslation()` | `whereTranslation(key: string, value: any, locale?: string): this` | Filters models that have a matching translation `key` and `value` (optionally scoped to `locale`) |
| `whereTranslationLike()` | `whereTranslationLike(key: string, value: string, locale?: string): this` | Filters models using `whereLike("value", value)` |
| `orWhereTranslation()` | `orWhereTranslation(key: string, value: any, locale?: string): this` | Adds an `OR` condition matching `key` and `value` |
| `orWhereTranslationLike()` | `orWhereTranslationLike(key: string, value: string, locale?: string): this` | Adds an `OR` condition using `whereLike("value", value)` |
| `whereTranslationIn()` | `whereTranslationIn(key: string, values: any[], locale?: string): this` | Filters models whose translation `value` is in `values` |
| `withTranslations()` | `withTranslations(): this` | Adds `"translations"` to eager-loaded relations |
| `withoutTranslations()` | `withoutTranslations(): this` | Removes `"translations"` from eager-loaded relations |
| `orderByTranslation()` | `orderByTranslation(key: string, direction: "asc" \| "desc" = "asc", locale?: string): this` | Orders results by a subquery on `translations.value` for `locale` (defaults to `getLocale()`) |

### `Translation` model

Represents a row in the `translations` table (`static table = "translations"`). Registered in `MorphMap` under `"translation"` and `"translations"`.

| Attribute | Type | Notes |
| --- | --- | --- |
| `id` | `string` | UUID primary key |
| `translatableType` / `translatable_type` | `string` | Morph type alias of the owning model |
| `translatableId` / `translatable_id` | `string` | Primary key of the owning model |
| `locale` | `string` | Locale code (up to 10 characters) |
| `key` | `string` | Attribute name (up to 100 characters) |
| `value` | `string \| null` | Translated value |
| `createdAt` / `created_at` | `Date` | Cast as `"datetime"` |
| `updatedAt` / `updated_at` | `Date \| null` | Cast as `"datetime"` |

Relations:

- `translatable<T extends Model = Model>()`: `morphTo<T>("translatable")` returning the owning model.

### Locale manager

Exported from `@vepr/translatable`:

| Function / Type | Signature | Description |
| --- | --- | --- |
| `LocaleResolver` | `() => string \| null \| undefined` | Callback type for dynamic locale resolution |
| `setLocaleResolver()` | `setLocaleResolver(resolver: LocaleResolver \| null): void` | Registers a custom synchronous locale resolver |
| `getLocale()` | `getLocale(): string` | Resolves locale from `withLocale` `AsyncLocalStorage`, then `customLocaleResolver`, then `globalThis.__VEPR_LOCALE_RESOLVER__`, then the global current locale (defaults to `"en"`) |
| `resolveLocale()` | `resolveLocale(): Promise<string>` | Asynchronously resolves locale, checking `globalThis.__VEPR_ASYNC_LOCALE_RESOLVER__` if `getLocale()` matches the default locale |
| `setLocale()` | `setLocale(locale: string): void` | Sets the global current locale |
| `getDefaultLocale()` | `getDefaultLocale(): string` | Returns the global default locale (defaults to `"en"`) |
| `setDefaultLocale()` | `setDefaultLocale(locale: string): void` | Sets the global default locale |
| `getFallbackLocale()` | `getFallbackLocale(): string` | Returns the fallback locale (defaults to `"en"`) |
| `setFallbackLocale()` | `setFallbackLocale(locale: string): void` | Sets the fallback locale |
| `withLocale()` | `withLocale<T>(locale: string, callback: () => T \| Promise<T>): Promise<T>` | Runs `callback` inside an isolated `AsyncLocalStorage` locale context |

## Usage examples

### Defining a translatable model

```ts
import { MorphMap } from "@vepr/orm";
import { TranslatableModel } from "@vepr/translatable";

export class Post extends TranslatableModel {
  static override table = "posts";
  static morphAlias = "post";
  static override translatable = ["title", "slug", "content"];
}

MorphMap.register({ post: Post });
```

### Creating and reading translations

```ts
import { setFallbackLocale, setLocale, withLocale } from "@vepr/translatable";

const post = new Post();
post.fillTranslations({
  en: { title: "Hello world", slug: "hello-world" },
  pl: { title: "Witaj swiecie", slug: "witaj-swiecie" },
});
await post.save();

setLocale("pl");
post.getAttribute("title"); // "Witaj swiecie"

await withLocale("en", async () => {
  post.getAttribute("title"); // "Hello world"
});

// Fallback resolution when a locale is missing
setFallbackLocale("en");
post.getTranslation("title", "de"); // "Hello world"
post.getTranslation("title", "de", false); // null
```

### Querying by translated fields

```ts
const matches = await Post.query()
  .whereTranslation("slug", "hello-world", "en")
  .orderByTranslation("title", "asc", "en")
  .get();

const searched = await Post.query()
  .whereTranslationLike("title", "%Hello%")
  .get();
```
