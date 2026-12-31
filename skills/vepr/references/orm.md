# Vepr ORM & Traits Guide (`@vepr/orm`)

`@vepr/orm` provides Knex-backed database connectivity, Active Record models, a fluent `QueryBuilder`, relations with eager loading, `AsyncLocalStorage` transactions, schema migrations, and database seeders.

---

## 1. Composition Root Setup

Register `DatabaseServiceProvider` (and `MigrationCliServiceProvider` from `@vepr/orm/cli` for CLI migration commands) in `lib/vepr.ts`:

```ts
import { Application } from "@vepr/core";
import { DatabaseServiceProvider } from "@vepr/orm";
import { MigrationCliServiceProvider } from "@vepr/orm/cli";
import { createArticlesTable } from "./migrations/0001_create_articles_table";

export const app = Application.configure()
  .use(DatabaseServiceProvider)
  .use(MigrationCliServiceProvider)
  .withMigrations([createArticlesTable])
  .create();
```

`DatabaseServiceProvider` reads `DATABASE_URL` (supporting `better-sqlite3`, `pg`, and `mysql2`) and initializes the shared Knex connection.

---

## 2. Defining Active Record Models

Extend `Model<TAttributes>` from `@vepr/orm` and configure `static override table`, `fillable`, and `casts`:

```ts
import { type CastType, Model } from "@vepr/orm";

export interface ArticleAttributes {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  content: string;
  published: boolean;
  authorId: string;
  createdAt?: Date;
  updatedAt?: Date | null;
}

export class Article extends Model<ArticleAttributes> {
  static override table = "articles";

  static override fillable = [
    "title",
    "slug",
    "excerpt",
    "content",
    "published",
    "authorId",
  ];

  static override casts: Record<string, CastType> = {
    published: "boolean",
    createdAt: "datetime",
    updatedAt: "datetime",
  };
}
```

### Instance & static CRUD

```ts
// Create
const article = await Article.create({
  title: "Hello Vepr",
  slug: "hello-vepr",
  content: "Body...",
  published: false,
  authorId: user.id,
});

// Find by primary key
const found = await Article.find(article.id);
const required = await Article.findOrFail(article.id);

// Update & delete
await article.update({ published: true });
await article.delete();
```

You can also instantiate, `fill(...)`, and call `await model.save()`.

---

## 3. QueryBuilder

Start queries with `Model.query()` or `Model.where(...)`:

```ts
const published = await Article.query()
  .where("published", true)
  .whereNotNull("excerpt")
  .orderBy("created_at", "desc")
  .limit(10)
  .get();

const bySlug = await Article.query().where("slug", slug).first();
const total = await Article.query().where("published", true).count();
const hasAny = await Article.query().where("author_id", userId).exists();
const page = await Article.query().orderBy("created_at", "desc").paginate(1, 20);
```

Supported chainable methods include `where`, `orWhere`, `whereIn`, `whereNull`, `whereNotNull`, `orderBy`, `limit`, `offset`, `with`, and terminal methods `get`, `first`, `firstOrFail`, `find`, `findOrFail`, `count`, `exists`, `paginate`, `update`, and `delete`.

---

## 4. Relations & Eager Loading

Define relation methods on your `Model` subclass using `hasOne`, `hasMany`, `belongsTo`, `belongsToMany`, or polymorphic helpers `morphOne`, `morphMany`, `morphTo`, and `morphToMany`:

```ts
import { Model } from "@vepr/orm";

export class User extends Model {
  static override table = "users";

  articles() {
    return this.hasMany(Article, "author_id");
  }
}

export class Article extends Model {
  static override table = "articles";

  author() {
    return this.belongsTo(User, "author_id");
  }
}
```

Eager-load relations with `.with(...)` to avoid N+1 queries:

```ts
const articles = await Article.query().with("author").get();
```

---

## 5. Transactions

Wrap multi-step writes in `transaction(...)` from `@vepr/orm`. It uses `AsyncLocalStorage`, so nested `Model` queries and updates automatically join the active transaction and roll back together on error:

```ts
import { transaction } from "@vepr/orm";

await transaction(async () => {
  const article = await Article.create({
    title: "Atomic Post",
    slug: "atomic-post",
    content: "...",
    published: false,
    authorId: user.id,
  });
  await article.update({ published: true });
});
```

For low-level Knex queries inside the same connection, use `getKnex()` (or `getActiveTransaction()`).

---

## 6. Migrations & Seeders

### Schema migrations

Define each migration with `name`, `up(_db, schema: Schema)`, and `down(_db, schema: Schema)`:

```ts
import type { Schema } from "@vepr/orm";

export const createArticlesTable = {
  name: "0001_create_articles_table",
  async up(_db: unknown, schema: Schema) {
    await schema.createTable("articles", (table) => {
      table.text("id").primaryKey();
      table.text("title").notNull();
      table.text("slug").notNull().unique();
      table.text("excerpt");
      table.text("content").notNull();
      table.boolean("published").notNull().default(false);
      table
        .text("author_id")
        .notNull()
        .references("users", "id")
        .onDelete("CASCADE");
      table.timestamp("created_at").notNull().defaultNow();
      table.timestamp("updated_at");
    });
  },
  async down(_db: unknown, schema: Schema) {
    await schema.dropTable("articles");
  },
};
```

Register migrations via `.withMigrations([...])` and manage them with CLI commands (provided by `MigrationCliServiceProvider`): `bun vepr migrate`, `bun vepr migrate:rollback`, `bun vepr migrate:status`, and `bun vepr db:seed`.

### Database seeders

Extend `Seeder` from `@vepr/orm` and keep `run()` idempotent so it can be executed safely multiple times via `bun vepr db:seed`:

```ts
import { Seeder } from "@vepr/orm";
import { Article } from "@/lib/models/Article";

export class DatabaseSeeder extends Seeder {
  async run(): Promise<void> {
    const existing = await Article.query().where("slug", "welcome").first();
    if (!existing) {
      await Article.create({
        title: "Welcome",
        slug: "welcome",
        content: "Hello Vepr",
        published: true,
        authorId: "admin",
      });
    }
  }
}
```

---

## 7. Polymorphic ORM Traits

Traits attach reusable domain behavior to any `Model` through polymorphic tables and composable TypeScript mixins (or dedicated base classes):

- **`@vepr/translatable`:** `Translatable(Model)` / `TranslatableModel`, `Translation` (`./migrations`, `./testing`)
- **`@vepr/taggable`:** `Taggable(Model)` / `TaggableModel`, `Tag` (`./migrations`, `./testing`)
- **`@vepr/categorizable`:** `Categorizable(Model)` / `CategorizableModel`, `Category` (`./migrations`, `./testing`)
- **`@vepr/commentable`:** `Commentable(Model)` / `CommentableModel`, `Comment` (`./migrations`, `./testing`)

Compose multiple traits cleanly on a single model:

```ts
import { Model } from "@vepr/orm";
import { Categorizable } from "@vepr/categorizable";
import { Commentable } from "@vepr/commentable";
import { Taggable } from "@vepr/taggable";
import { Translatable } from "@vepr/translatable";

export class Article extends Commentable(
  Taggable(Categorizable(Translatable(Model))),
) {
  static override table = "articles";
  static translatable = ["title", "content"];
}
```

Always register each trait's migrations alongside your application migrations in `.withMigrations([...])`.

---

## 8. Rules for Agents

- Always use `static override table = "..."` (never `tableName`).
- Never import `@vepr/orm` inside a package's `domain/` or `application/` layers.
- Ensure `await bootstrap()` has run before executing any model query in Next.js Server Components, Route Handlers, or Server Actions.
