# Vepr Core Guide (`@vepr/core`)

`@vepr/core` provides the IoC container, application lifecycle (`Application.configure()`), service providers, event bus, structured error handling, configuration, and transport-agnostic HTTP ports.

---

## 1. IoC Container & Dependency Injection (`@vepr/core/ioc`)

### Tokens & decorators

Use `Symbol.for(...)` tokens for ports/interfaces, or class constructors directly:

```ts
import { Inject, Injectable, type Token } from "@vepr/core/ioc";

export interface IGreetingService {
  greet(name: string): string;
}

export const GREETING_SERVICE: Token<IGreetingService> = Symbol.for(
  "app:greeting-service",
);

@Injectable()
export class GreetingController {
  constructor(
    @Inject(GREETING_SERVICE) private readonly greetings: IGreetingService,
  ) {}
}
```

### Resolving dependencies

```ts
import { app, container } from "@vepr/core";

const service = await app(GREETING_SERVICE);
// or from the container directly:
const same = await container.resolve(GREETING_SERVICE);
```

---

## 2. Service Providers & Application Lifecycle

Every module wires its bindings in a `ServiceProvider`:

- **`register()`** - bind interfaces, tokens, and singletons into `this.container` (runs synchronously/in order before `boot()`).
- **`boot()`** - run startup logic, register event listeners, or resolve already-bound dependencies.
- **`commands()`** - return CLI `CommandEntry[]` classes for `@vepr/core/cli`.

```ts
import { ServiceProvider } from "@vepr/core";

export class AppServiceProvider extends ServiceProvider {
  override register(): void {
    this.container.singleton(GREETING_SERVICE, () => ({
      greet: (name: string) => `Hello, ${name}!`,
    }));
  }

  override async boot(): Promise<void> {
    // runs after all providers are registered
  }
}
```

Configure the application in `lib/vepr.ts` and call `await app.bootstrap()` once via a concurrency-safe `bootstrap()` wrapper. Use `.isolated()` when creating an independent container instance (for example in CLI tools like `create-vepr` or isolated tests).

---

## 3. Event Bus (`@vepr/core/events`)

Use `EVENT_BUS` (`IEventBus` / `eventBus`) to publish and subscribe to domain or application events:

```ts
import { app, EVENT_BUS } from "@vepr/core";

const bus = await app(EVENT_BUS);

const unsubscribe = bus.subscribe(
  "article:published",
  "audit-logger",
  async (event) => {
    console.log("[vepr:events] Published:", event.payload);
  },
);

await bus.publish("article:published", { articleId: "123" }, "articles");
```

Use `publishStrict(...)` when subscriber errors should fail the caller instead of being caught.

---

## 4. Errors & Results (`@vepr/core/errors`)

Use `AppError` factory helpers and `Result<T>` (`ok(data)`, `handleActionError(err)`):

- `AppError.BadRequest(message, details?)`
- `AppError.Unauthorized(message?, details?)`
- `AppError.Forbidden(message?, details?)`
- `AppError.NotFound(message?, details?)`
- `AppError.Conflict(message, details?)`
- `AppError.RateLimited(message?, details?)`
- `AppError.Validation(message, details?)`
- `AppError.Internal(message?, details?)`

`isControlFlowError(err)` and `httpStatusForErrorCode(code)` map `AppError` codes cleanly in Next.js Server Actions and Route Handlers without swallowing `redirect()` / `notFound()` control-flow errors.

---

## 5. Configuration (`@vepr/core/config`)

Resolve `CONFIG_SERVICE` (`ConfigService`) or `VEPR_CONFIG` (`VeprConfigProvider` / `getVeprConfig()`):

```ts
import { app, CONFIG_SERVICE } from "@vepr/core";

const config = await app(CONFIG_SERVICE);
const appUrl = config.get("APP_URL", "http://localhost:3000");
```

---

## 6. HTTP Ports, Next.js & Hono Transports (`@vepr/core/http`, `@vepr/core/next`, `@vepr/core/hono`)

- **Next.js:** Register `NextTransportServiceProvider` from `@vepr/core/next` so `COOKIE_STORE` and `REQUEST_CONTEXT` integrate with Next.js `cookies()`, `headers()`, and `redirect()`.
- **Hono:** Register `HonoTransportServiceProvider` from `@vepr/core/hono` and mount `veprHonoMiddleware({ bootstrap })` on your `Hono` app so `COOKIE_STORE`, `REQUEST_CONTEXT`, and `HonoRedirectError` work per request via `AsyncLocalStorage`.
- **Fallback:** In CLI commands and tests, `@vepr/core` automatically falls back to `MemoryCookieStore` and `MemoryRequestContext`.
- Use `verifySameOrigin(request)` from `@vepr/core/http` for CSRF origin checks in custom Route Handlers.

---

## 7. Built-in Cache, Queue, Rate Limit & Validation

`@vepr/core` registers in-memory defaults for cache, queue, and rate limiting automatically:

- **Cache (`@vepr/core/cache`):** Resolve `CACHE_PROVIDER` (`ICacheProvider`), customize via `.withCache(...)` or swap in `@vepr/cache-redis`.
- **Queue (`@vepr/core/queue`):** Resolve `JOB_QUEUE` (`IJobQueue`), enable the application job runner via `.withQueue({ worker: { enabled: true } })` (`registerHandler`, `enqueue` with `delayMs`, `maxRetries`, `backoffMs`), or swap in `@vepr/queue-database` / `@vepr/queue-redis`.
- **Rate Limit (`@vepr/core/rate-limit`):** Configure defaults via `.withRateLimit({ limit: 60, windowMs: 60_000 })` and enforce via `assertRateLimit(key, opts?)`.
- **Validation (`@vepr/core/validation`):** Validate Zod / Standard Schema v1 / custom schemas with `validateInput(schema, input)` and `formDataToObject(formData)`.

---

## 8. Console CLI (`@vepr/core/cli`)

`@vepr/core/cli` is Node-only and intentionally separated from the root `@vepr/core` barrel so client bundles never pull in filesystem or TypeScript loader code.

### Project discovery

When running `bun vepr <command>`, `ConsoleApplication` locates the project root, loads `lib/vepr.ts` (or `vepr.console.ts`), and extracts `Application` from `app`, `application`, `default`, `createApplication`, or `create`. No separate `vepr.console.ts` is needed when `lib/vepr.ts` exports `app`.

### Authoring & registering commands

Extend `Command` from `@vepr/core/cli` and register via `ServiceProvider.commands()`:

```ts
import {
  Command,
  type CommandInput,
  type Output,
  withSpinner,
} from "@vepr/core/cli";

export class SyncDataCommand extends Command {
  static signature =
    "data:sync {target? : Optional target} {--force : Re-sync all records}";
  static description = "Synchronize remote data into the local database";
  static hidden = process.env.NODE_ENV === "production";

  async handle(input: CommandInput, output: Output): Promise<number> {
    const force = Boolean(input.option("force"));
    await withSpinner(output, "Synchronizing...", async () => {
      // perform async work
    });
    output.success(force ? "Forced sync complete." : "Sync complete.");
    return 0;
  }
}
```

Signature syntax supports `{arg : Desc}`, `{arg? : Desc}`, `{--flag : Desc}`, and `{--opt=default : Desc}`.

### Built-in commands

- `list`, `help {command?}`, `about`
- `config:show {key?}`, `env:check`
- `make:command`
- `queue:work`, `queue:drain`, `queue:failed`, `queue:clear {--force}` (manage application job queue entries)

### Output helpers & testing

- **Messages & styling:** `output.info()`, `output.success()`, `output.warn()`, `output.error()`, `output.writeln()`, `formatStyled(output, color, text)`
- **Spinners & tables:** `output.spinner()`, `withSpinner()`, `output.table(headers, rows)`, `renderTable()`
- **Prompts:** `output.ask()`, `output.confirm()`, `output.select()`, `output.multiselect()`
- **Testing:** Pass `BufferedOutput` (or `NonInteractiveOutput`) into `ConsoleApplication` to capture output deterministically without a TTY.
