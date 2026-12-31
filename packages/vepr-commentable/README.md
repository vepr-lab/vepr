# @vepr/commentable

Polymorphic threaded comment system for Vepr ORM. `@vepr/commentable` provides a `Comment` model with parent-child reply threading, moderation statuses, configurable author resolution, and a `Commentable` mixin and `CommentableModel` base class.

## Key features

- **Mixin and base class API**: Extend `CommentableModel` directly or compose `Commentable(Base)` with any `Model` subclass.
- **Threaded replies**: `Comment` supports nested discussions via `parent_id`, `parent()`, `replies()`, and `comment.reply(...)`.
- **Moderation statuses**: Built-in `status` values (`"pending"`, `"approved"`, `"spam"`, `"rejected"`, `"trash"`) and `approvedComments()` helper.
- **Authenticated and guest authors**: Supports `author_id` (linked to a configurable `CommentAuthorModel`) as well as guest `author_name` and `author_email` fields.
- **Query builder scopes**: Filter models with `whereHasComments()` and eager load with `withComments()`.
- **Testing utilities**: Includes `CommentFactory` with `forCommentable()`, `pending()`, `approved()`, and `spam()` states under `@vepr/commentable/testing`.

## Installation and dependencies

Install `@vepr/commentable` alongside `@vepr/orm`:

```bash
bun add @vepr/commentable @vepr/orm
```

### Dependencies and optional peer dependencies

| Package | Type | Version | Notes |
| --- | --- | --- | --- |
| `@vepr/orm` | Dependency | `1.0.0` | Required ORM base classes, relations, and `MorphMap` |
| `@vepr/auth` | Optional peer dependency | `^1.0.0` | Optional user model integration for authenticated comment authors |

## Package exports

`@vepr/commentable` exposes three entry points in `package.json`:

| Subpath | Description |
| --- | --- |
| `@vepr/commentable` | Exports `Commentable`, `CommentableModel`, `CommentableQueryBuilder`, `Comment`, `DefaultCommentAuthor`, `setCommentAuthorModel`, `getCommentAuthorModel`, `mixinCommentableQueryMethods`, and migrations |
| `@vepr/commentable/migrations` | Exports `createCommentsTable`, `migrations`, and `commentableMigrations` |
| `@vepr/commentable/testing` | Exports `CommentFactory` and `createCommentFactory` |

## Setup and migrations

Run the package migration to create the `comments` table:

```ts
import { migrations as commentableMigrations } from "@vepr/commentable/migrations";
```

The `20260906300000_create_comments_table` migration creates the `comments` table:

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `commentable_type` | `text` | Not null |
| `commentable_id` | `text` | Not null |
| `author_id` | `uuid` | Nullable |
| `author_name` | `text` | Nullable |
| `author_email` | `text` | Nullable |
| `parent_id` | `uuid` | Nullable |
| `content` | `text` | Not null |
| `status` | `text` | Not null, defaults to `"approved"` |
| `created_at` | `timestamp` | Managed by `timestamps()` |
| `updated_at` | `timestamp` | Managed by `timestamps()` |

Indexes:

- `idx_comments_lookup` on `(commentable_type, commentable_id)`
- `idx_comments_parent_id` on `(parent_id)`
- `idx_comments_status` on `(status)`

<!-- prettier-ignore -->
> [!NOTE]
> The `down()` function preserves the `comments` table across individual plugin rollbacks because multiple independent plugins share it.

## API reference

### `CommentableModel` and `Commentable`

Both `CommentableModel` and `Commentable(Base)` implement `ICommentableModel`.

| Method | Signature | Description |
| --- | --- | --- |
| `comments()` | `comments(): MorphMany<any, Comment>` | Defines the `morphMany(Comment, "commentable")` relation |
| `approvedComments()` | `approvedComments(): Promise<Comment[]>` | Queries `comments().query().where("status", "approved").get()` |
| `addComment()` | `addComment(attributes: { content: string; authorId?: string \| null; authorName?: string \| null; authorEmail?: string \| null; parentId?: string \| null; status?: "pending" \| "approved" \| "spam" \| "rejected" \| "trash" }): Promise<Comment>` | Creates and saves a new `Comment` for this model (defaults `status` to `"approved"`) |

### `CommentableQueryBuilder` and `mixinCommentableQueryMethods`

| Method | Signature | Description |
| --- | --- | --- |
| `whereHasComments()` | `whereHasComments(): this` | Filters models that have at least one comment |
| `withComments()` | `withComments(): this` | Eager loads `"comments"` |

### `Comment` model

Extends `Model<CommentAttributes>` (`static table = "comments"`, `static morphAlias = "comment"`). Registered in `MorphMap` under `"comment"`.

| Method | Signature | Description |
| --- | --- | --- |
| `author()` | `author(): Relation<Comment, any>` | `belongsTo` relation using `getCommentAuthorModel()` and `"author_id"` |
| `parent()` | `parent(): Relation<Comment, Comment>` | `belongsTo(Comment, "parent_id")` for parent comment |
| `replies()` | `replies(): Relation<Comment, Comment>` | `hasMany(Comment, "parent_id")` for child replies |
| `commentable()` | `commentable(): Relation<Comment, any>` | `morphTo("commentable")` for the owning model |
| `reply()` | `reply(attributes: { content: string; authorId?: string \| null; authorName?: string \| null; authorEmail?: string \| null; status?: "pending" \| "approved" \| "spam" \| "rejected" \| "trash" }): Promise<Comment>` | Creates and saves a child reply inheriting `commentable_type` and `commentable_id` with `parent_id` set to `this.id` |

### Author model configuration

| Export | Signature | Description |
| --- | --- | --- |
| `DefaultCommentAuthor` | `class DefaultCommentAuthor extends Model` | Fallback model targeting `table = "users"` and `morphAlias = "user"` |
| `setCommentAuthorModel()` | `setCommentAuthorModel(model: CommentAuthorModel \| null): void` | Registers a custom author model class |
| `getCommentAuthorModel()` | `getCommentAuthorModel(): CommentAuthorModel` | Returns the custom author model if set, otherwise `MorphMap.getModel("user")`, otherwise `DefaultCommentAuthor` |

### Testing utilities (`@vepr/commentable/testing`)

| Export | Description |
| --- | --- |
| `CommentFactory` | Extends `Factory<Comment>` with `forCommentable(target, type?)`, `pending()`, `approved()`, and `spam()` state helpers |
| `createCommentFactory()` | Factory helper returning `new CommentFactory()` |

## Usage examples

### Adding comments and threaded replies

```ts
import { Model, MorphMap } from "@vepr/orm";
import { Commentable } from "@vepr/commentable";

export class Post extends Commentable(Model) {
  static override table = "posts";
  static morphAlias = "post";
}

MorphMap.register({ post: Post });

const post = await Post.create({ title: "Release notes" });

const comment = await post.addComment({
  content: "Great update!",
  authorName: "Alex",
  authorEmail: "alex@example.com",
  status: "pending",
});

const reply = await comment.reply({
  content: "Thanks for reading!",
  authorId: "user-uuid",
});
```

### Querying commentable models

```ts
const commentedPosts = await Post.query()
  .withComments()
  .whereHasComments()
  .get();

const approved = await post.approvedComments();
```
