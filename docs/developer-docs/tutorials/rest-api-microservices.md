# Building REST APIs and microservices with Vepr

This tutorial demonstrates how to build RESTful web services with Vepr using Next.js Route Handlers (`app/api/`): high-performance API endpoints co-located with your Next.js application, sharing database models and authentication.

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

Implement `GET` (list with pagination) and `POST` (create with Bearer token authentication and Zod validation):

```ts
// app/api/articles/route.ts
import { NextResponse } from "next/server";
import { getCurrentSession } from "@vepr/auth";
import { AppError, httpStatusForErrorCode } from "@vepr/core";
import { Article } from "@/lib/models/article";
import { bootstrap } from "@/lib/vepr";
import { z } from "zod";

const createArticleSchema = z.object({
  title: z.string().min(3),
  slug: z.string().min(3),
  content: z.string().min(10),
  is_published: z.boolean().default(false),
});

export async function GET(request: Request) {
  await bootstrap();

  const url = new URL(request.url);
  const page = Number(url.searchParams.get("page") ?? 1);
  const perPage = Number(url.searchParams.get("perPage") ?? 10);

  const paginated = await Article.query()
    .where("is_published", true)
    .orderBy("created_at", "desc")
    .paginate(page, perPage);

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

    // 2. Validate request payload
    const body = await request.json();
    const parsed = createArticleSchema.safeParse(body);
    if (!parsed.success) {
      throw AppError.Validation("Invalid input", parsed.error.format());
    }

    // 3. Create record using Active Record ORM
    const article = await Article.create(parsed.data);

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

Handle single-resource `GET`, `PUT`, and `DELETE` requests:

```ts
// app/api/articles/[id]/route.ts
import { NextResponse } from "next/server";
import { getCurrentSession } from "@vepr/auth";
import { AppError, httpStatusForErrorCode } from "@vepr/core";
import { Article } from "@/lib/models/article";
import { bootstrap } from "@/lib/vepr";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await bootstrap();
  const { id } = await params;

  const article = await Article.find(Number(id));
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

    const { id } = await params;
    const article = await Article.find(Number(id));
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
