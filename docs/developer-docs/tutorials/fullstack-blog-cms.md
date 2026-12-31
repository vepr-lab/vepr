# Building a full-stack multilingual blog CMS

This tutorial walks you step by step through building a complete multilingual blog and Content Management System (CMS) with Next.js App Router, `@vepr/core`, `@vepr/orm`, `@vepr/translatable`, `@vepr/taggable`, and `@vepr/auth`.

## Step 1: Scaffold the project and install packages

Initialize a new Vepr application with `create-vepr` and install the database, authentication, and polymorphic ORM trait packages:

```bash
bun create vepr@latest acme-blog
cd acme-blog
bun add @vepr/orm @vepr/auth @vepr/translatable @vepr/taggable
```

Generate an encryption key for `@vepr/auth` and add it to `.env`:

```bash
echo "ENCRYPTION_KEY=$(openssl rand -base64 16)" >> .env
echo "DATABASE_URL=./dev.sqlite" >> .env
```

## Step 2: Create the `posts` migration and register trait migrations

Scaffold a database migration for the `posts` table:

```bash
bun vepr make:migration create_posts_table
```

Update the generated migration file in `migrations/` so `posts` stores the non-translatable fields (`id`, `author_id`, `is_published`, and timestamps), while localized `title`, `slug`, and `content` values live in `@vepr/translatable`:

```ts
// migrations/20261017000000_create_posts_table.ts
import { type Migration, Schema } from "@vepr/orm";

export const createPostsTable: Migration = {
  name: "20261017000000_create_posts_table",
  async up() {
    await Schema.create("posts", (table) => {
      table.increments("id").primary();
      table.integer("author_id").notNullable().index();
      table.boolean("is_published").notNullable().defaultTo(false);
      table.timestamps(true, true);
    });
  },
  async down() {
    await Schema.dropIfExists("posts");
  },
};
```

In `migrations/index.ts`, combine your `createPostsTable` migration with the migrations from `@vepr/translatable/migrations` and `@vepr/taggable/migrations`:

```ts
// migrations/index.ts
import { migrations as taggableMigrations } from "@vepr/taggable/migrations";
import { migrations as translatableMigrations } from "@vepr/translatable/migrations";
import { createPostsTable } from "./20261017000000_create_posts_table";

export const appMigrations = [
  ...translatableMigrations,
  ...taggableMigrations,
  createPostsTable,
];
```

## Step 3: Define the `Post` model with `Translatable` and `Taggable`

Create `lib/models/post.ts` and compose `Translatable` and `Taggable` around `@vepr/orm`'s `Model`:

```ts
// lib/models/post.ts
import { User } from "@vepr/auth/models";
import { type BelongsTo, Model } from "@vepr/orm";
import { Taggable } from "@vepr/taggable";
import { Translatable } from "@vepr/translatable";

export class Post extends Taggable(Translatable(Model)) {
  static override table = "posts";
  static override translatable = ["title", "slug", "content"];

  declare id: number;
  declare author_id: number;
  declare is_published: boolean;
  declare title: string;
  declare slug: string;
  declare content: string;

  protected static override casts = {
    is_published: "boolean",
  } as const;

  public author(): BelongsTo<User> {
    return this.belongsTo(User, "author_id");
  }
}
```

## Step 4: Wire the composition root (`lib/vepr.ts`)

Register `DatabaseServiceProvider`, `AuthServiceProvider`, and `.withMigrations(appMigrations)` in `lib/vepr.ts`:

```ts
// lib/vepr.ts
import { AuthServiceProvider } from "@vepr/auth";
import { DatabaseServiceProvider } from "@vepr/orm";
import { Application } from "@vepr/core";
import { appMigrations } from "../migrations";

export const app = Application.configure()
  .use(DatabaseServiceProvider)
  .use(AuthServiceProvider)
  .withMigrations(appMigrations)
  .create();

export async function bootstrap(): Promise<void> {
  await app.bootstrap();
}
```

## Step 5: Create a Server Action to publish multilingual posts

Write a Server Action in `app/actions/posts.ts` that verifies the authenticated session via `getCurrentSession()`, creates a `Post` with English and German translations, and attaches tags inside a single database transaction:

```ts
// app/actions/posts.ts
"use server";

import { getCurrentSession } from "@vepr/auth";
import { transaction } from "@vepr/orm";
import { AppError, handleActionError, ok } from "@vepr/core";
import { bootstrap } from "@/lib/vepr";
import { Post } from "@/lib/models/post";

export interface CreatePostInput {
  translations: {
    en: { title: string; slug: string; content: string };
    de: { title: string; slug: string; content: string };
  };
  tags: string[];
}

export async function createPostAction(input: CreatePostInput) {
  try {
    await bootstrap();
    const session = await getCurrentSession();

    if (!session?.user) {
      throw AppError.Unauthorized("You must sign in before publishing a post.");
    }

    const post = await transaction(async () => {
      const created = new Post({
        author_id: session.user.id,
        is_published: true,
      });
      created.fillTranslations(input.translations);
      await created.save();
      await created.syncTags(input.tags);
      return created;
    });

    return ok({ id: post.id, slug: post.slug });
  } catch (e) {
    return handleActionError(e, "createPostAction");
  }
}
```

## Step 6: Render the localized blog feed in a Server Component

In `app/page.tsx`, eager-load translations (`withTranslations`), author (`with("author")`), and tags (`with("tags")`) to render the published blog feed with zero N+1 queries:

```tsx
// app/page.tsx
import { withLocale } from "@vepr/translatable";
import { bootstrap } from "@/lib/vepr";
import { Post } from "@/lib/models/post";

export const dynamic = "force-dynamic";

export default async function BlogIndexPage() {
  await bootstrap();

  const posts = await withLocale("en", async () =>
    Post.query()
      .where("is_published", true)
      .withTranslations(["en", "de"])
      .with("author", "tags")
      .orderBy("created_at", "desc")
      .get(),
  );

  return (
    <main className="mx-auto max-w-3xl py-12">
      <h1 className="text-3xl font-bold">Latest Articles</h1>
      <div className="mt-8 space-y-6">
        {posts.map((post) => (
          <article key={post.id} className="rounded-lg border p-6">
            <h2 className="text-xl font-semibold">{post.title}</h2>
            <p className="mt-2 text-muted-foreground">{post.content}</p>
          </article>
        ))}
      </div>
    </main>
  );
}
```
