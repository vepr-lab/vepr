# Building REST APIs and microservices with Vepr

This tutorial demonstrates how to build RESTful web services with Vepr using either Next.js Route Handlers (`app/api/`) or a standalone Hono microservice (`@vepr/core/hono`), sharing database models, validation, and authentication.

---

## Pattern 1: REST endpoints with Next.js Route Handlers

Next.js App Router defines API endpoints in `app/api/**/route.ts` files. By integrating `@vepr/core` and `@vepr/orm`, your route handlers benefit from Active Record models, transactions, typed error handling, and session authentication.

### Step 1: Define the model

Create an Active Record model in `lib/models/article.ts`:

```ts
// lib/models/article.ts
import { Model } from "@vepr/orm";

export class Article extends Model {
  static override table = "articles";

  declare id: number;
  declare title: string;
  declare slug: string;
  declare content: string;
  declare is_published: boolean;

  protected static override casts = {
    is_published: "boolean",
  } as const;
}
```

### Step 2: Create a collection Route Handler (`app/api/articles/route.ts`)

Implement `GET` (list with validated pagination query parameters) and `POST` (create with session authentication and request body validation through `validateInput` from `@vepr/core/validation`):

```ts
// lib/validation/articles.ts
import { z } from "zod";

export const createArticleSchema = z.object({
  title: z.string().trim().min(3).max(200),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits, and hyphens"),
  content: z.string().trim().min(10),
  is_published: z.boolean().default(false),
});

export const listArticlesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(10),
});

export const articleIdSchema = z.coerce.number().int().positive();
```

Sharing schemas in `lib/validation/` lets Route Handlers, Server Actions, and Hono routes enforce identical rules.

```ts
// app/api/articles/route.ts
import { getCurrentSession } from "@vepr/auth";
import { AppError, httpStatusForErrorCode } from "@vepr/core";
import { validateInput } from "@vepr/core/validation";
import { NextResponse } from "next/server";
import { Article } from "@/lib/models/article";
import {
  createArticleSchema,
  listArticlesQuerySchema,
} from "@/lib/validation/articles";
import { bootstrap } from "@/lib/vepr";

export async function GET(request: Request) {
  await bootstrap();

  const url = new URL(request.url);
  const query = await validateInput(
    listArticlesQuerySchema,
    Object.fromEntries(url.searchParams),
  );
  if (!query.success) {
    return NextResponse.json(query, {
      status: httpStatusForErrorCode(query.error.code),
    });
  }

  const paginated = await Article.query()
    .where("is_published", true)
    .orderBy("created_at", "desc")
    .paginate(query.data.page, query.data.perPage);

  return NextResponse.json(paginated);
}

export async function POST(request: Request) {
  try {
    await bootstrap();

    // 1. Authenticate via session cookie or Authorization: Bearer <token>
    const { user } = await getCurrentSession();
    if (!user) {
      throw AppError.Unauthorized("Authentication required.");
    }

    // 2. Validate request payload (malformed JSON is treated as invalid input)
    const body = await request.json().catch(() => null);
    const validated = await validateInput(createArticleSchema, body);
    if (!validated.success) {
      return NextResponse.json(validated, {
        status: httpStatusForErrorCode(validated.error.code),
      });
    }

    // 3. Create record using Active Record ORM
    const article = await Article.create(validated.data);

    return NextResponse.json(article, { status: 201 });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(error.toJSON(), {
        status: httpStatusForErrorCode(error.code),
      });
    }
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
```

### Step 3: Create an item Route Handler (`app/api/articles/[id]/route.ts`)

Handle single-resource `GET` and `DELETE` requests. Validate dynamic route segments too, so malformed IDs return `400` instead of reaching the database:

```ts
// app/api/articles/[id]/route.ts
import { getCurrentSession } from "@vepr/auth";
import { AppError, httpStatusForErrorCode } from "@vepr/core";
import { validateInput } from "@vepr/core/validation";
import { NextResponse } from "next/server";
import { Article } from "@/lib/models/article";
import { articleIdSchema } from "@/lib/validation/articles";
import { bootstrap } from "@/lib/vepr";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await bootstrap();

  const id = await validateInput(articleIdSchema, (await params).id);
  if (!id.success) {
    return NextResponse.json(id, {
      status: httpStatusForErrorCode(id.error.code),
    });
  }

  const article = await Article.find(id.data);
  if (!article) {
    return NextResponse.json(AppError.NotFound("Article not found").toJSON(), {
      status: 404,
    });
  }

  return NextResponse.json(article);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await bootstrap();

    const { user } = await getCurrentSession();
    if (!user) {
      throw AppError.Unauthorized();
    }

    const id = await validateInput(articleIdSchema, (await params).id);
    if (!id.success) {
      return NextResponse.json(id, {
        status: httpStatusForErrorCode(id.error.code),
      });
    }

    const article = await Article.find(id.data);
    if (!article) {
      throw AppError.NotFound();
    }

    await article.delete();
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(error.toJSON(), {
        status: httpStatusForErrorCode(error.code),
      });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
```

---

## Pattern 2: Standalone REST API with Hono (`@vepr/core/hono`)

For standalone microservices and API-only backends, scaffold the `base-hono` starter or register `HonoTransportServiceProvider` with `veprHonoMiddleware`:

```bash
bun create vepr@latest my-api --template=base-hono
```

Wire the composition root in `lib/vepr.ts`:

```ts
import { Application, CacheServiceProvider } from "@vepr/core";
import { HonoTransportServiceProvider } from "@vepr/core/hono";
import { DatabaseServiceProvider } from "@vepr/orm";
import { MigrationCliServiceProvider } from "@vepr/orm/cli";

export const app = Application.configure()
  .use(HonoTransportServiceProvider)
  .use(CacheServiceProvider)
  .use(DatabaseServiceProvider)
  .use(MigrationCliServiceProvider)
  .create();

let bootstrapPromise: Promise<void> | null = null;

export async function bootstrap(): Promise<void> {
  if (app.isBootstrapped()) return;
  if (!bootstrapPromise) {
    bootstrapPromise = app.bootstrap().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}
```

Mount `veprHonoMiddleware({ bootstrap })` in your Hono server (`index.ts`):

```ts
import { httpStatusForErrorCode } from "@vepr/core";
import { veprHonoMiddleware } from "@vepr/core/hono";
import { validateInput } from "@vepr/core/validation";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { Article } from "./lib/models/article";
import {
  createArticleSchema,
  listArticlesQuerySchema,
} from "./lib/validation/articles";
import { bootstrap } from "./lib/vepr";

const server = new Hono();
server.use("*", veprHonoMiddleware({ bootstrap }));

server.get("/articles", async (c) => {
  const query = await validateInput(listArticlesQuerySchema, c.req.query());
  if (!query.success) {
    return c.json(
      query,
      httpStatusForErrorCode(query.error.code) as ContentfulStatusCode,
    );
  }

  const articles = await Article.query()
    .where("is_published", true)
    .orderBy("created_at", "desc")
    .paginate(query.data.page, query.data.perPage);
  return c.json(articles);
});

server.post("/articles", async (c) => {
  const body = await c.req.json().catch(() => null);
  const validated = await validateInput(createArticleSchema, body);
  if (!validated.success) {
    return c.json(
      validated,
      httpStatusForErrorCode(validated.error.code) as ContentfulStatusCode,
    );
  }

  const article = await Article.create(validated.data);
  return c.json(article, 201);
});

export default server;
```

Because the same `createArticleSchema` backs both the Next.js Route Handler and the Hono route, invalid payloads produce an identical `{ success: false, error: { code: "VALIDATION_ERROR", message, details } }` response body in both runtimes.
