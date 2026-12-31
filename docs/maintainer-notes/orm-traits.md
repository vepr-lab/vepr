# Modular ORM Traits

Polymorphic ORM traits provide vertical database features across diverse models without altering their core tables.

## Polymorphic ORM traits

```
┌──────────────────┐       ┌──────────────────────┐
│     Articles     │       │       Products       │
│  id, title, slug │       │  id, name, sku, price │
└─────────┬────────┘       └──────────┬───────────┘
          │                           │
          └─────────────┬─────────────┘
                        │
                        ▼
          ┌───────────────────────────┐
          │        Translations       │
          │ translatable_type, ..._id │
          │ locale, field, value      │
          └───────────────────────────┘
```

### Available traits

The framework includes four core traits that share this polymorphic design:

| Trait package | Schema strategy | Key capabilities |
| --- | --- | --- |
| `@vepr/translatable` | Shared `translations` table (`translatable_type`, `translatable_id`, `locale`, `field`, `value`). | Stores localized attribute strings without adding language columns to parent tables. |
| `@vepr/taggable` | Shared `tags` and `taggables` pivot table (`taggable_type`, `taggable_id`, `tag_id`). | Enables tagging any model with support for tag slugging and counts. |
| `@vepr/categorizable` | Shared `categories` and `categorizables` pivot table. | Hierarchical category trees with parent-child nesting. |
| `@vepr/commentable` | Shared `comments` table (`commentable_type`, `commentable_id`, `parent_id`). | Threaded user discussions and review ratings. |

### Applying traits to models

Traits are applied to `Model` subclasses either by extending the trait base class (`TranslatableModel`) or by composing the mixin function (`Translatable`):

```ts
import { Model } from "@vepr/orm";
import { Translatable } from "@vepr/translatable";

class BaseArticle extends Model {
  static override table = "articles";
}

export class Article extends Translatable(BaseArticle) {
  static translatable = ["title", "content", "summary"];
}
```

## Maintainer rules for traits

1. **Preserve polymorphic indexes:** When altering trait schemas, ensure compound indexes on `(<morph>_type, <morph>_id)` are maintained to preserve query performance across large datasets.
2. **Keep traits framework-agnostic:** ORM traits depend only on `@vepr/orm` (and optionally `@vepr/translatable` or `@vepr/auth` as a peer dependency) without UI framework coupling.
