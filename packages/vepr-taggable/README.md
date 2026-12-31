# @vepr/taggable

Polymorphic tagging system for Vepr ORM. `@vepr/taggable` provides a shared `Tag` model backed by `@vepr/translatable`, a polymorphic `taggables` pivot table, and a `Taggable` mixin and `TaggableModel` base class.

## Key features

- **Mixin and base class API**: Extend `TaggableModel` directly or compose `Taggable(Base)` with any `Model` subclass.
- **Multilingual tags**: `Tag` extends `TranslatableModel` with `name`, `slug`, and `description` translatable fields.
- **Flexible tag resolution**: Attach, detach, or sync tags using tag names, UUIDs, or `Tag` model instances; unknown names are automatically created via `Tag.findOrCreateByName`.
- **Query builder scopes**: Filter models with `whereTag`, `whereAnyTag`, `whereAllTags`, and eager load with `withTags`.
- **Testing utilities**: Includes `TagFactory` and `TagSeeder` under `@vepr/taggable/testing`.

## Installation and dependencies

Install `@vepr/taggable` along with its required `@vepr/orm` and `@vepr/translatable` dependencies:

```bash
bun add @vepr/taggable @vepr/orm @vepr/translatable
```

### Dependencies

| Package | Version | Notes |
| --- | --- | --- |
| `@vepr/orm` | `1.0.0` | Required ORM base classes, `MorphToMany`, and `MorphMap` |
| `@vepr/translatable` | `1.0.0` | Required for `Tag` multilingual attributes |

## Package exports

`@vepr/taggable` exposes three entry points in `package.json`:

| Subpath | Description |
| --- | --- |
| `@vepr/taggable` | Exports `Taggable`, `TaggableModel`, `TaggableQueryBuilder`, `Tag`, `slugifyTag`, `resolveTagIds`, `mixinTaggableQueryMethods`, and migrations |
| `@vepr/taggable/migrations` | Exports `createTagsTables`, `migrations`, and `taggableMigrations` |
| `@vepr/taggable/testing` | Exports `TagFactory`, `createTagFactory`, and `TagSeeder` |

## Setup and migrations

Ensure the `@vepr/translatable` migration runs so the `translations` table exists, then run the `@vepr/taggable` migration:

```ts
import { migrations as translatableMigrations } from "@vepr/translatable/migrations";
import { migrations as taggableMigrations } from "@vepr/taggable/migrations";
```

The `20260906100000_create_tags_tables` migration creates two tables:

### `tags` table

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `created_at` | `timestamp` | Managed by `timestamps()` |
| `updated_at` | `timestamp` | Managed by `timestamps()` |

### `taggables` pivot table

| Column | Type | Constraints |
| --- | --- | --- |
| `tag_id` | `uuid` | Not null |
| `taggable_id` | `text` | Not null |
| `taggable_type` | `text` | Not null |
| `created_at` | `timestamp` | Defaults to current timestamp |

Indexes and constraints on `taggables`:

- Unique constraint on `(tag_id, taggable_id, taggable_type)`
- Index `idx_taggables_lookup` on `(taggable_type, taggable_id)`
- Index `idx_taggables_tag_id` on `(tag_id)`

<!-- prettier-ignore -->
> [!NOTE]
> The `down()` function intentionally leaves `tags` and `taggables` intact on rollback because multiple independent plugins may share these tables.

## API reference

### `TaggableModel` and `Taggable`

Both `TaggableModel` and the `Taggable(Base)` mixin implement `ITaggableModel` and attach `TaggableQueryBuilder` methods to `Model.query()`.

| Method | Signature | Description |
| --- | --- | --- |
| `tags()` | `tags(): MorphToMany<any, Tag>` | Defines the `morphToMany(Tag, "taggable")` relation |
| `attachTags()` | `attachTags(tags: (string \| Tag)[] \| string \| Tag, locale = "pl"): Promise<this>` | Resolves tag IDs (creating missing tags by name in `locale`) and attaches them |
| `detachTags()` | `detachTags(tags?: (string \| Tag)[] \| string \| Tag, locale = "pl"): Promise<this>` | Detaches the specified tags, or detaches all tags when `tags` is omitted |
| `syncTags()` | `syncTags(tags: (string \| Tag)[] \| string \| Tag, locale = "pl"): Promise<this>` | Replaces all attached tags with the resolved set |

### `TaggableQueryBuilder` and `mixinTaggableQueryMethods`

| Method | Signature | Description |
| --- | --- | --- |
| `whereTag()` | `whereTag(nameOrSlug: string, locale?: string): this` | Filters models having a tag whose translated `name` or `slug` equals `nameOrSlug` |
| `whereAnyTag()` | `whereAnyTag(namesOrSlugs: string[], locale?: string): this` | Filters models having at least one tag matching any value in `namesOrSlugs` |
| `whereAllTags()` | `whereAllTags(namesOrSlugs: string[], locale?: string): this` | Chains `whereTag` for every item in `namesOrSlugs` |
| `withTags()` | `withTags(): this` | Eager loads `"tags.translations"` |

`mixinTaggableQueryMethods(builder)` attaches these four methods onto an existing query builder instance, which `Taggable(Base).query()` uses to preserve methods from composed mixins.

### `Tag` model

Extends `TranslatableModel<TagAttributes>` (`static table = "tags"`, `static morphAlias = "tag"`). Registered in `MorphMap` under `"tag"`.

Translatable fields: `["name", "slug", "description"]`.

| Static method | Signature | Description |
| --- | --- | --- |
| `findOrCreateByName()` | `findOrCreateByName(name: string, locale = "pl"): Promise<Tag>` | Trims `name`, generates a slug with `slugifyTag()`, queries for a matching `name` or `slug` in `locale`, and creates a new `Tag` if none exists |

### Helper functions

| Function | Signature | Description |
| --- | --- | --- |
| `slugifyTag()` | `slugifyTag(text: string): string` | Normalizes text to a lowercase URL slug while preserving Unicode letters and numbers |
| `resolveTagIds()` | `resolveTagIds(tags: (string \| Tag)[] \| string \| Tag, locale = "pl"): Promise<string[]>` | Converts `Tag` instances, UUID strings, and tag names into a deduplicated array of tag IDs |

### Testing utilities (`@vepr/taggable/testing`)

| Export | Description |
| --- | --- |
| `TagFactory` | Extends `Factory<Tag>` and generates `pl` and `en` `name` and `slug` translations on `createOne()` |
| `createTagFactory()` | Factory helper returning `new TagFactory()` |
| `TagSeeder` | Extends `Seeder`; seeds 10 tags via `Tag.factory(10).create()` when `Tag.count()` is `0` |

## Usage examples

### Adding tagging to a model

```ts
import { Model, MorphMap } from "@vepr/orm";
import { Taggable } from "@vepr/taggable";

export class Article extends Taggable(Model) {
  static override table = "articles";
  static morphAlias = "article";
}

MorphMap.register({ article: Article });
```

### Attaching, syncing, and querying tags

```ts
const article = await Article.create({ title: "Intro to Vepr" });

// Attach tags by name (creates missing Tag records in the specified locale)
await article.attachTags(["TypeScript", "ORM"], "en");

// Replace existing tags
await article.syncTags(["TypeScript", "Framework"], "en");

// Query articles by tag name or slug
const tsArticles = await Article.query()
  .withTags()
  .whereTag("typescript", "en")
  .get();

const matchingAll = await Article.query()
  .whereAllTags(["TypeScript", "Framework"], "en")
  .get();
```
