# Your first application

Every Vepr project defines a server-side composition root - by convention at `lib/vepr.ts` in Next.js - that configures the `Application` instance, registers `ServiceProvider` classes, and exports an idempotent `bootstrap()` helper.

## Create the composition root

The `Application.configure()` builder from `@vepr/core` lets you assemble service providers in a deterministic order. When `app.bootstrap()` runs, Vepr automatically prepends `KernelServiceProvider`, which registers core kernel services (`ConfigService`, `EventBus`) along with fallback in-memory HTTP transport adapters (`MemoryCookieStore` for `COOKIE_STORE` and `MemoryRequestContext` for `REQUEST_CONTEXT`).

When running inside Next.js, register `NextTransportServiceProvider` so cookies and request headers read from the active framework request:

```ts
// lib/vepr.ts (Next.js)
import { Application } from "@vepr/core";
import { NextTransportServiceProvider } from "@vepr/core/next";

export const app = Application.configure()
  .use(NextTransportServiceProvider)
  .create();

let bootstrapPromise: Promise<void> | null = null;

/**
 * Main system bootstrap function.
 * Safe for concurrent invocations across layouts, pages, and server actions.
 */
export async function bootstrap(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = app.bootstrap().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}
```

### HTTP transport ports (`COOKIE_STORE` and `REQUEST_CONTEXT`)

`@vepr/core` decouples feature packages from framework-specific globals using two IoC ports:

- **`COOKIE_STORE` (`ICookieStore`):** Reads, sets, and deletes HTTP cookies.
- **`REQUEST_CONTEXT` (`IHttpRequestContext`):** Reads request headers and handles redirects.

By default, `KernelServiceProvider` binds `MemoryCookieStore` and `MemoryRequestContext`, which work in CLI commands, standalone scripts, and unit tests. Registering `NextTransportServiceProvider` (`@vepr/core/next`) binds `NextCookieStore` and `NextRequestContext` (using `next/headers` and `next/navigation`).

## Add feature providers

As your application grows, chain additional service providers onto `Application.configure()`. You can pass either a `ServiceProvider` class constructor or a factory function `(container) => new Provider(container, options)` when passing configuration options:

```ts
// lib/vepr.ts
import { AuthServiceProvider } from "@vepr/auth";
import {
  DatabaseServiceProvider,
  MigrationServiceProvider,
} from "@vepr/orm";
import { IntlServiceProvider } from "@vepr/intl";
import { Application } from "@vepr/core";
import { NextTransportServiceProvider } from "@vepr/core/next";
import { MailServiceProvider } from "@vepr/mail";
import { SettingsServiceProvider } from "@vepr/settings";
import { StorageServiceProvider } from "@vepr/storage";

export const app = Application.configure()
  .use(NextTransportServiceProvider)
  .use(DatabaseServiceProvider)
  .use(MigrationServiceProvider)
  .use((c) => new AuthServiceProvider(c, { autoMigrate: true }))
  .use((c) => new SettingsServiceProvider(c, { autoMigrate: true }))
  .use(StorageServiceProvider)
  .use(MailServiceProvider)
  .use(IntlServiceProvider)
  .create();
```

## Understand the two-phase bootstrap lifecycle

When you call `await app.bootstrap()`, the kernel executes two sequential phases across all registered providers:

1. **Registration phase (`register()`):** Calls `provider.register()` synchronously on every provider in registration order. Providers bind tokens, factories, and classes into the IoC container without performing I/O or resolving other services.
2. **Boot phase (`boot()`):** Calls `await provider.boot()` asynchronously on every provider in registration order. Because every token is already registered, `boot()` hooks can safely resolve dependencies from the container, run database migrations, and subscribe to event bus topics.

<!-- prettier-ignore -->
> [!IMPORTANT]
> Always wrap `app.bootstrap()` in a shared promise (such as `bootstrap()`) or React's `cache()`. If bootstrap fails, reset the cached promise in `.catch()` so subsequent requests can retry initialization.

## Resolve services with `app()`

Once the application is booted, use the `app()` helper function from `@vepr/core` to resolve services by class constructor or token:

```ts
import { app, CONFIG_SERVICE, type IConfigService } from "@vepr/core";
import { SettingsService } from "@vepr/settings";

// Resolve by class token
const settings = await app(SettingsService);
const siteName = await settings.get("site.name", "My Vepr App");

// Resolve by Symbol token
const config = await app<IConfigService>(CONFIG_SERVICE);
const isDebug = config.getBoolean("DEBUG", false);
```

## Write a custom `ServiceProvider`

You can encapsulate your own domain services and startup logic (such as ensuring custom tables or seeding initial data) inside a `ServiceProvider`:

```ts
import { Injectable, ServiceProvider, app } from "@vepr/core";

@Injectable()
export class BillingService {
  public calculateTax(amountCents: number): number {
    return Math.round(amountCents * 0.23);
  }
}

export class BillingServiceProvider extends ServiceProvider {
  register(): void {
    this.container.register({
      token: BillingService,
      useClass: BillingService,
      singleton: true,
    });
  }

  async boot(): Promise<void> {
    const billing = await app(BillingService);
    // Perform any async startup checks here
  }
}
```

## Next steps

Learn how to connect your composition root to Next.js:

- [Next.js integration](./nextjs-integration.md) - trigger `bootstrap()` automatically via `instrumentation.ts` and call Vepr services from Server Components and Server Actions.
- [Project structure and configuration](./project-structure.md) - explore how `vepr.config.ts` and migrations are organized.
