# @vepr/categorizable

Hierarchical polymorphic categorization system for Vepr ORM. `@vepr/categorizable` provides a nested `Category` model backed by `@vepr/translatable`, polymorphic many-to-many and single-category relations, and a `Categorizable` mixin and `CategorizableModel` base class.

## Key features

- **Mixin and base class API**: Extend `CategorizableModel` directly or compose `Categorizable(Base)` with any `Model` subclass.
- **Hierarchical categories**: `Category` supports parent-child nesting through `parent_id`, `parent()`, and `children()`.
- **Multilingual categories**: `Category` extends `TranslatableModel` with `name`, `slug`, and `description` translatable fields.
- **Many-to-many and single-category access**: Access all assigned categories with `categories()` or the primary category with `category()` (`MorphOneCategory`).
- **Query builder scopes**: Filter models by category name, slug, or UUID using `whereCategory`, `whereInCategories`, and `withCategories`.
- **Testing utilities**: Includes `CategoryFactory` and `CategorySeeder` under `@vepr/categorizable/testing`.

## Installation and dependencies

Install `@vepr/categorizable` alongside `@vepr/orm` and `@vepr/translatable`:

```bash
bun add @vepr/categorizable @vepr/orm @vepr/translatable
```

### Dependencies

| Package | Version | Notes |
| --- | --- | --- |
| `@vepr/orm` | `1.0.0` | Required ORM base classes, relations, and `MorphMap` |
| `@vepr/translatable` | `1.0.0` | Required for `Category` multilingual attributes |

## Package exports

`@vepr/categorizable` exposes three entry points in `package.json`:

| Subpath | Description |
| --- | --- |
| `@vepr/categorizable` | Exports `Categorizable`, `CategorizableModel`, `CategorizableQueryBuilder`, `MorphOneCategory`, `Category`, `slugifyCategory`, `resolveCategoryIds`, `mixinCategorizableQueryMethods`, and migrations |
| `@vepr/categorizable/migrations` | Exports `createCategoriesTables`, `migrations`, and `categorizableMigrations` |
| `@vepr/categorizable/testing` | Exports `CategoryFactory`, `createCategoryFactory`, and `CategorySeeder` |

## Setup and migrations

Ensure the `@vepr/translatable` migration runs first, then run the `@vepr/categorizable` migration:

```ts
import { migrations as translatableMigrations } from "@vepr/translatable/migrations";
import { migrations as categorizableMigrations } from "@vepr/categorizable/migrations";
```

The `20260906200000_create_categories_tables` migration creates two tables:

### `categories` table

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `parent_id` | `uuid` | Nullable, indexed (`idx_categories_parent_id`) |
| `created_at` | `timestamp` | Managed by `timestamps()` |
| `updated_at` | `timestamp` | Managed by `timestamps()` |

### `categorizables` pivot table

| Column | Type | Constraints |
| --- | --- | --- |
| `category_id` | `uuid` | Not null |
| `categorizable_id` | `text` | Not null |
| `categorizable_type` | `text` | Not null |
| `created_at` | `timestamp` | Defaults to current timestamp |

Indexes and constraints on `categorizables`:

- Unique constraint on `(category_id, categorizable_id, categorizable_type)`
- Index `idx_categorizables_lookup` on `(categorizable_type, categorizable_id)`
- Index `idx_categorizables_cat_id` on `(category_id)`

<!-- prettier-ignore -->
> [!NOTE]
> The `down()` function preserves `categories` and `categorizables` across individual plugin rollbacks because multiple plugins may share these tables.

## API reference

### `CategorizableModel` and `Categorizable`

Both `CategorizableModel` and `Categorizable(Base)` implement `ICategorizableModel`.

| Method | Signature | Description |
| --- | --- | --- |
| `categories()` | `categories(): MorphToMany<any, Category>` | Defines the `morphToMany(Category, "categorizable")` relation |
| `category()` | `category(): MorphOneCategory<any, Category>` | Returns the first related `Category` (or `null`) via `MorphOneCategory` |
| `assignCategory()` | `assignCategory(category: string \| Category, locale = "pl"): Promise<this>` | Resolves a category by UUID, `Category` instance, or name (creating it if missing) and attaches it |
| `syncCategories()` | `syncCategories(categories: (string \| Category)[] \| string \| Category, locale = "pl"): Promise<this>` | Replaces all assigned categories with the resolved IDs |
| `detachCategories()` | `detachCategories(categories?: (string \| Category)[] \| string \| Category, locale = "pl"): Promise<this>` | Detaches the specified categories, or all categories if omitted |

### `MorphOneCategory`

A `Relation` wrapper around `MorphToMany` that resolves a single `Category | null` on `get()` and sets the first matched category during eager loading (`match()`).

### `CategorizableQueryBuilder` and `mixinCategorizableQueryMethods`

| Method | Signature | Description |
| --- | --- | --- |
| `whereCategory()` | `whereCategory(nameOrSlugOrId: string, locale?: string): this` | Filters models linked to a category matching a UUID or a translated `name`/`slug` |
| `whereInCategories()` | `whereInCategories(namesOrSlugsOrIds: string[], locale?: string): this` | Filters models linked to any category matching the given UUIDs, names, or slugs |
| `withCategories()` | `withCategories(): this` | Eager loads `"categories.translations"` |

### `Category` model

Extends `TranslatableModel<CategoryAttributes>` (`static table = "categories"`, `static morphAlias = "category"`). Registered in `MorphMap` under `"category"`.

Translatable fields: `["name", "slug", "description"]`.

| Member | Signature | Description |
| --- | --- | --- |
| `parent()` | `parent(): Relation<Category, Category>` | `belongsTo(Category, "parent_id")` relation |
| `children()` | `children(): Relation<Category, Category>` | `hasMany(Category, "parent_id")` relation |
| `findOrCreateByName()` | `static findOrCreateByName(name: string, parentId?: string \| null, locale = "pl"): Promise<Category>` | Finds an existing category by translated `name` or `slug` (optionally scoped by `parentId`), or creates one |

### Helper functions

| Function | Signature | Description |
| --- | --- | --- |
| `slugifyCategory()` | `slugifyCategory(text: string): string` | Converts text to a lowercase URL slug while preserving Unicode letters and numbers |
| `resolveCategoryIds()` | `resolveCategoryIds(categories: (string \| Category)[] \| string \| Category, locale = "pl"): Promise<string[]>` | Resolves `Category` instances, UUIDs, and category names into a deduplicated array of category IDs |

### Testing utilities (`@vepr/categorizable/testing`)

| Export | Description |
| --- | --- |
| `CategoryFactory` | Extends `Factory<Category>` and populates `pl` and `en` `name`, `slug`, and `description` translations in `createOne()` |
| `createCategoryFactory()` | Factory helper returning `new CategoryFactory()` |
| `CategorySeeder` | Extends `Seeder`; creates 5 categories with `Category.factory(5).create()` when `Category.count()` is `0` |

## Usage examples

### Defining a categorizable model and nested categories

```ts
import { Model, MorphMap } from "@vepr/orm";
import { Categorizable, Category } from "@vepr/categorizable";

export class Post extends Categorizable(Model) {
  static override table = "posts";
  static morphAlias = "post";
}

MorphMap.register({ post: Post });

const root = await Category.findOrCreateByName("Engineering", null, "en");
const child = await Category.findOrCreateByName("Databases", root.id, "en");
```

### Assigning and querying categories

```ts
const post = await Post.create({ title: "Indexing strategies" });
await post.assignCategory(child);

// Query by category slug, name, or UUID
const posts = await Post.query()
  .withCategories()
  .whereCategory("databases", "en")
  .get();
```
