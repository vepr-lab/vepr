# Next.js integration

Vepr complements Next.js rather than replacing it. Next.js owns the HTTP server, React Server Components (RSC), client hydration, and build pipeline (`next dev`, `next build`, `next start`), while Vepr provides the backend service container, ORM, authentication, and plugin system around your requests.

## Responsibilities: Next.js vs. Vepr

The table below summarizes how responsibilities are divided between Next.js and Vepr in a full-stack application:

| Concern                     | Native Next.js                                       | Next.js with Vepr                                                                                                                                |
| --------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Application lifecycle**   | No shared IoC container or ordered boot step         | `@vepr/core` registers and boots `ServiceProvider` classes once per server process                                                             |
| **Routing**                 | File-system routes in `app/`                         | File-system routes in `app/` plus dynamic plugin route trees mounted via `app/[...catchAll]/page.tsx`                                            |
| **Request state**           | Direct `cookies()` and `headers()` calls             | `COOKIE_STORE` (`NextCookieStore`) and `REQUEST_CONTEXT` (`NextRequestContext`) provided by `@vepr/core/next` (`NextTransportServiceProvider`) |
| **Database & transactions** | Bring your own client and manual transaction passing | `@vepr/orm` Active Record models and `AsyncLocalStorage`-backed `transaction()` blocks                                                      |
| **Authentication & RBAC**   | Custom middleware and session logic                  | `@vepr/auth` Server Actions (`signIn`, `signUp`, `signOut`), `getCurrentSession()`, and role/permission guards                                   |
| **Error handling**          | Unstructured exceptions across actions               | `AppError`, `Result<T>`, `ok()`, and `handleActionError()` with Next.js redirect preservation                                                    |

## Automatic startup with `instrumentation.ts`

Next.js executes the `register()` hook in `instrumentation.ts` once when the server process starts. Calling `bootstrap()` inside `instrumentation.ts` ensures your IoC container is booted before requests arrive:

```ts
// instrumentation.ts
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const { bootstrap } = await import("./lib/vepr");
  await bootstrap();
}
```

Checking `process.env.NEXT_RUNTIME !== "nodejs"` prevents Edge runtime workers from importing Node-only packages (such as `@vepr/orm` or `better-sqlite3`).

### Build-time safety (`next build`)

During `next build`, Next.js imports page modules to collect static metadata. `@vepr/core` automatically detects the Next.js production build phase (`NEXT_PHASE === "phase-production-build"`) and skips `app.bootstrap()` so your build never requires a live database connection. You can also force this behavior explicitly by setting `SKIP_VEPR_INIT=true` in your build environment.

## Using Vepr in Server Components

In React Server Components, you can query Active Record models, read translations, or inspect the current user session directly on the server:

```tsx
// app/dashboard/page.tsx
import { getCurrentSession } from "@vepr/auth";
import { getTranslation } from "@vepr/intl";
import { redirect } from "next/navigation";
import { bootstrap } from "@/lib/vepr";

export default async function DashboardPage() {
  await bootstrap();

  const { user } = await getCurrentSession();
  if (!user) {
    redirect("/signin");
  }

  const { t } = await getTranslation("common");

  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">
        {t("dashboard.welcome", { name: user.name })}
      </h1>
    </main>
  );
}
```

## Using Vepr in Server Actions

Wrap Next.js Server Actions with `ok()`, `AppError`, and `handleActionError()` from `@vepr/core` to return strongly typed `Result<T>` objects to your client forms:

```ts
// app/actions/profile.ts
"use server";

import { getCurrentSession } from "@vepr/auth";
import { AppError, handleActionError, ok, type Result } from "@vepr/core";
import { SettingsService } from "@vepr/settings";
import { app } from "@vepr/core";
import { bootstrap } from "@/lib/vepr";

export async function updateSiteTitleAction(
  newTitle: string,
): Promise<Result<{ title: string }>> {
  try {
    await bootstrap();

    const { user } = await getCurrentSession();
    if (!user) {
      throw AppError.Unauthorized("You must be signed in.");
    }

    if (!newTitle.trim()) {
      throw AppError.Validation("Site title cannot be empty.");
    }

    const settings = await app(SettingsService);
    await settings.set("site.title", newTitle.trim());

    return ok({ title: newTitle.trim() });
  } catch (error) {
    return handleActionError(error, "Settings:UpdateSiteTitle");
  }
}
```

<!-- prettier-ignore -->
> [!TIP]
> `handleActionError()` automatically inspects the caught error for Next.js `NEXT_REDIRECT` and `NEXT_NOT_FOUND` digests and rethrows them untouched, so calling `redirect()` or `notFound()` inside a `try` block works as expected.

## Using Vepr in Route Handlers

Call `bootstrap()` at the start of your `app/api/*/route.ts` handlers before resolving services or querying models:

```ts
// app/api/health/route.ts
import { NextResponse } from "next/server";
import { bootstrap } from "@/lib/vepr";

export async function GET() {
  await bootstrap();
  return NextResponse.json({ status: "ok" });
}
```

## Respecting server and client boundaries

Because Vepr includes both Node.js backend services and React client hooks, always import from the subpath matching your component environment:

| Package          | Server-only imports (RSC, Server Actions, Route Handlers)                               | Client Component imports (`"use client"`)                                               |
| ---------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `@vepr/core`   | `@vepr/core`, `@vepr/core/server`, `@vepr/core/cli`                               | Types and error helpers (`type Result`)                                                 |
| `@vepr/orm` | `@vepr/orm`, `@vepr/orm/migrations` (never import in client components)       | None                                                                                    |
| `@vepr/auth`     | `@vepr/auth`, `@vepr/auth/models`                                                       | None (define Server Actions in your application)                                         |
| `@vepr/rbac`     | `@vepr/rbac`, `@vepr/rbac/models`, `@vepr/rbac/migrations`                              | None                                                                                    |
| `@vepr/intl`     | `@vepr/intl` (`getTranslation`, `getCurrentLocale`), `@vepr/intl/react/server` (`I18nProvider`)        | `@vepr/intl/react` (`useTranslation`, `I18nProvider`)                                   |
| `@vepr/ui`       | `@vepr/ui` (presentational components, server-safe variants)                            | `@vepr/ui`, `@vepr/ui/components/*` (interactive Base UI components)                   |

<!-- prettier-ignore -->
> [!WARNING]
> Never import `lib/vepr.ts`, `@vepr/orm`, or `@vepr/auth/models` inside a file marked with `"use client"`. Client components must interact with backend services through Next.js Server Actions or API Route Handlers.

## Running Vepr in other frameworks

While Vepr is built primarily for Next.js, its hexagonal port architecture lets you run the container, ORM, authentication, localization, mail, settings, and storage packages in any other HTTP server (such as **Express**, **Fastify**, or standalone Node.js/Bun services).

`KernelServiceProvider` defaults to in-memory fallback adapters (`MemoryCookieStore` and `MemoryRequestContext`), while Next.js applications register `NextTransportServiceProvider` from `@vepr/core/next`. In other frameworks, you can override those two ports by binding your own custom implementations of `ICookieStore` and `IHttpRequestContext`:

```ts
// src/lib/vepr.ts (Custom HTTP framework example)
import { AuthServiceProvider } from "@vepr/auth";
import { DatabaseServiceProvider } from "@vepr/orm";
import {
  Application,
  COOKIE_STORE,
  type CookieOptions,
  type ICookieStore,
  type IHttpRequestContext,
  REQUEST_CONTEXT,
  ServiceProvider,
} from "@vepr/core";

class CustomCookieStore implements ICookieStore {
  async get(name: string): Promise<string | null> {
    // Read cookie from your framework's active request context
    return null;
  }

  async set(
    name: string,
    value: string,
    options?: CookieOptions,
  ): Promise<void> {
    // Append Set-Cookie header to your framework's active response context
  }

  async delete(name: string): Promise<void> {
    // Expire cookie in your framework's active response context
  }
}

class CustomRequestContext implements IHttpRequestContext {
  async getHeader(name: string): Promise<string | null> {
    // Read header from your framework's active request context
    return null;
  }

  redirect(url: string): never {
    // Trigger your framework's HTTP redirect exception
    throw new Error(`Redirect to ${url}`);
  }
}

class CustomTransportServiceProvider extends ServiceProvider {
  register(): void {
    this.container.register({
      token: COOKIE_STORE,
      useClass: CustomCookieStore,
      singleton: true,
    });

    this.container.register({
      token: REQUEST_CONTEXT,
      useClass: CustomRequestContext,
      singleton: true,
    });
  }
}

export const app = Application.configure()
  .use(CustomTransportServiceProvider)
  .use(DatabaseServiceProvider)
  .use(AuthServiceProvider)
  .create();
```

For unit and integration tests, `@vepr/core` also provides in-memory implementations (`MemoryCookieStore` and `MemoryRequestContext`). For stateless REST APIs (such as a standalone Express service using `@vepr/orm`), you can initialize the database or container directly without calling cookie or redirect adapters.

## Next steps

Explore how files and configuration are laid out in a Vepr project:

- [Project structure and configuration](./project-structure.md) - understand `vepr.config.ts` and the directory layout.
