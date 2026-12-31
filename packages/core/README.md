# @vepr/core

Core dependency injection container, event bus, application lifecycle, error handling, HTTP transport ports, and framework adapters for Vepr.

## Key features

- **IoC container (`Container`)**: Supports class, value, and async factory bindings, singleton and transient lifetimes, `@Injectable()` and `@Inject(token)` decorators, circular dependency detection, in-flight deduplication, and method parameter injection via `container.call()`.
- **Application lifecycle (`Application` and `ApplicationBuilder`)**: Orchestrates `ServiceProvider` registration, command collection, booting, and reverse-order shutdown with global or isolated container support.
- **Event bus (`EventBus`)**: Typed pub/sub with `subscribe`, `once`, `unsubscribe`, `publish`, and `publishStrict` (raising an error or `AggregateError` on handler failure while always rethrowing framework control-flow signals).
- **Domain errors and results (`AppError`, `Result<T>`)**: Transport-agnostic `ErrorCode` values, `ok()`, `handleActionError()`, `httpStatusForErrorCode()`, and `isControlFlowError()`.
- **Configuration (`ConfigService`, `getVeprConfig`)**: Environment-seeded config store plus `jiti`-based `vepr.config.{ts,mjs,js}` loading on the server.
- **HTTP transport ports and adapters**: `ICookieStore`, `IHttpRequestContext`, `verifySameOrigin`, in-memory fallbacks, the Next.js adapter (`@vepr/core/next`), and the Hono adapter (`@vepr/core/hono`).
- **Cache (`ICacheProvider`, `MemoryCacheProvider`)**: Built-in in-memory key-value cache port, with an external Redis driver (`@vepr/cache-redis`).
- **Job queue (`IJobQueue`, `MemoryJobQueue`)**: Built-in background job queue port with delayed execution, automatic retries, dead-letter capture, and external SQL database (`@vepr/queue-database`) or Redis (`@vepr/queue-redis`) drivers.
- **Rate limiting (`IRateLimiter`, `MemoryRateLimiter`, `assertRateLimit`)**: Built-in in-memory fixed-window rate limiter port and guard helper.
- **Validation (`validateInput`, `formDataToObject`)**: Zero-dependency schema validation for Zod, Standard Schema v1, and `FormData` payloads returning `Result<T>`.
- **Console CLI (`@vepr/core/cli`)**: Node-only Artisan-style `ConsoleApplication`, `Command` base class, signature parser, output formatters, and `vepr` binary.

## Installation

```bash
bun add @vepr/core
```

`@vepr/core` depends on `jiti` (`^2.4.2`) and `reflect-metadata` (`^0.2.2`), and targets Node.js 24 or later with ESM (`"type": "module"`).

<!-- prettier-ignore -->
> [!NOTE]
> Constructor and method metadata injection relies on TypeScript `experimentalDecorators` and `emitDecoratorMetadata` being enabled in your `tsconfig.json`. When injecting classes, use value imports rather than `import type` so `design:paramtypes` metadata is preserved at runtime.

## Package exports

| Subpath | Description |
| --- | --- |
| `@vepr/core` | Root barrel exporting `cache` (`MemoryCacheProvider`, `CACHE_PROVIDER`, `ICacheProvider`), `composition`, `config`, `errors`, `events`, `http` (including `MemoryCookieStore` and `MemoryRequestContext`), `ioc`, `queue` (`MemoryJobQueue`, `JOB_QUEUE`, `IJobQueue`), `rate-limit` (`MemoryRateLimiter`, `RATE_LIMITER`, `IRateLimiter`, `assertRateLimit`), and `validation` (`validateInput`, `formDataToObject`). |
| `@vepr/core/server` | Re-exports `@vepr/core` plus server-only `config/server` (`getVeprConfig`, `clearVeprConfigCache`, `VeprConfigProvider`) and `KernelServiceProvider`. |
| `@vepr/core/ioc` | `Container`, `container`, `app`, `ServiceProvider`, `@Injectable`, `@Inject`, `Token`, and `ProviderDef`. |
| `@vepr/core/events` | `EventBus`, `eventBus`, `EVENT_BUS`, `IEventBus`, `SystemEvent`, `SystemEventsMap`, `EventHandler`, and `PublishOptions`. |
| `@vepr/core/errors` | `AppError`, `ErrorCode`, `IAppError`, `Result`, `AppErrorJson`, `ok`, `handleActionError`, `httpStatusForErrorCode`, and `isControlFlowError`. |
| `@vepr/core/http` | `COOKIE_STORE`, `REQUEST_CONTEXT`, `ICookieStore`, `IHttpRequestContext`, `CookieOptions`, `RequestLike`, `MemoryCookieStore`, `MemoryRequestContext`, and `verifySameOrigin`. |
| `@vepr/core/config` | `ConfigService`, `CONFIG_SERVICE`, `VEPR_CONFIG`, `DEFAULT_CONFIG`, `IConfigService`, `IVeprConfigProvider`, and `VeprConfig`. |
| `@vepr/core/cache` | `CACHE_PROVIDER`, `ICacheProvider`, `MemoryCacheProvider`, and `CacheServiceProvider`. |
| `@vepr/core/queue` | `JOB_QUEUE`, `IJobQueue`, `MemoryJobQueue`, `QueueServiceProvider`, and job/dead-letter types. |
| `@vepr/core/rate-limit` | `RATE_LIMITER`, `IRateLimiter`, `MemoryRateLimiter`, `RateLimitServiceProvider`, and `assertRateLimit`. |
| `@vepr/core/validation` | `validateInput`, `formDataToObject`, `ValidationIssue`, `SafeParseSchema`, `StandardSchemaLike`, and `SchemaValidator`. |
| `@vepr/core/cli` | Node-only `ConsoleApplication`, `runConsole`, `Command`, `CommandInput`, `CommandRegistry`, `BufferedOutput`, `ConsoleOutput`, and built-in commands (`vepr` binary). |
| `@vepr/core/next` | `NextTransportServiceProvider`, `NextCookieStore`, and `NextRequestContext`. |
| `@vepr/core/hono` | `HonoTransportServiceProvider`, `HonoCookieStore`, `HonoRequestContext`, `veprHonoMiddleware`, `runWithHonoContext`, `getHonoContext`, and `HonoRedirectError`. |
| `./package.json` | Package manifest metadata. |

## Architecture and core concepts

### Application lifecycle

`Application.configure()` returns an `ApplicationBuilder` to compose `ServiceProvider` classes, factory functions `(c: Container) => ServiceProvider`, or pre-built `ServiceProvider` instances.

During `application.bootstrap()`:

1. Browser guard: returns immediately if `typeof window !== "undefined"`.
2. Build guard: returns immediately if `NEXT_PHASE === "phase-production-build"` or `SKIP_VEPR_INIT === "true"`.
3. Deduplication: concurrent `bootstrap()` calls share the same in-flight promise.
4. Provider instantiation: prepends `KernelServiceProvider` and instantiates each unique provider constructor once.
5. **Register pass**: awaits `provider.register()` on all providers in order.
6. **Command collection**: if `Symbol.for("vepr:kernel:commands")` is registered in the container, collects `provider.commands()` from providers that define it.
7. **Boot pass**: awaits `provider.boot()` on all providers that define it.
8. Emits `"system:ready"` on `eventBus`.

During `application.shutdown()`:

1. Calls `provider.shutdown()` in reverse provider order.
2. Publishes `"system:stop"` on `eventBus`.
3. Clears global bootstrap flags (or resets the container and instance state when `isolated` is enabled).

### Global versus isolated state

By default, `Application` uses the `globalThis`-backed `container` singleton and tracks `__VEPR_BOOTSTRAPPED__` globally. Pass `Application.configure().isolated()` or `.withContainer(customContainer)` to isolate bootstrap state and container bindings per instance (recommended for tests).

### `KernelServiceProvider`

Automatically prepended during `Application.bootstrap()`. In `register()`, it binds:

- `EventBus` and `EVENT_BUS` to the global `eventBus` singleton.
- `ConfigService` and `CONFIG_SERVICE` to `ConfigService` (singleton).
- `VEPR_CONFIG` to `VeprConfigProvider` (singleton).
- `COOKIE_STORE` to `MemoryCookieStore` and `REQUEST_CONTEXT` to `MemoryRequestContext` (only if not already registered, so framework providers or the CLI can bind their own adapters beforehand).
- `CACHE_PROVIDER` to `MemoryCacheProvider` (only if not already registered, so `@vepr/cache-redis` or a custom `ICacheProvider` can override it).
- `JOB_QUEUE` to `MemoryJobQueue` (only if not already registered, so external driver packages such as `@vepr/queue-database` and `@vepr/queue-redis` can override it) and `RATE_LIMITER` to `MemoryRateLimiter`.

In `boot()`, it loads `vepr.config.*` via `VEPR_CONFIG` and copies defined keys into `ConfigService`.

## API reference

### IoC container (`@vepr/core/ioc`)

- `type Token<T = any> = string | symbol | (new (...args: any[]) => T)`
- `interface ProviderDef<T = any>` - `{ token, useClass?, useValue?, useFactory?, inject?, singleton? }` (`singleton` defaults to `true` when omitted or not `false`).
- `class Container`:
  - `register<T>(def: ProviderDef<T>): void`
  - `has(token: Token<any>): boolean` - Always returns `true` for `Container` itself.
  - `resolve<T>(token: Token<T>): Promise<T>` - Resolves a registered token or auto-instantiates an unregistered class constructor. Throws `AppError.Internal` on circular dependencies, missing non-class tokens, or erased `Object` dependencies.
  - `make<T>(token: Token<T>): Promise<T>` - Alias for `resolve()`.
  - `call<T = any>(target: any, methodKey: string | symbol, ...extraArgs: any[]): Promise<T>` - Resolves `@Inject` or `design:paramtypes` parameters from the container and fills remaining parameters from `extraArgs`.
  - `clear(): void` - Clears cached instances and in-flight promises while keeping provider definitions.
  - `reset(): void` - Clears provider definitions, cached instances, and in-flight promises.
- `container: Container` - Global `globalThis`-backed container instance.
- `app(): Container` / `app<T>(token: Token<T>): Promise<T>` - Returns `container` or resolves `token` from it.
- `@Injectable(): ClassDecorator`
- `@Inject(token: Token<any>): ParameterDecorator` - Works on constructor and method parameters.
- `abstract class ServiceProvider`:
  - `constructor(protected container: Container)`
  - `abstract register(): void | Promise<void>`
  - `boot?(): void | Promise<void>`
  - `commands?(): unknown[] | Promise<unknown[]>`
  - `shutdown?(): void | Promise<void>`

### Application and builder

- `type ProviderEntry = (new (c: Container) => ServiceProvider) | ((c: Container) => ServiceProvider) | ServiceProvider`
- `interface ApplicationOptions` - `{ container?: Container; isolated?: boolean }`
- `class ApplicationBuilder`:
  - `withContainer(customContainer: Container): this`
  - `isolated(enabled?: boolean): this`
  - `use(provider: ProviderEntry): this`
  - `with(provider: ProviderEntry): this`
  - `withProviders(providers: ProviderEntry[]): this`
  - `withCache(options?: CacheServiceOptions): this`
  - `withQueue(options?: QueueServiceOptions): this`
  - `withRateLimit(options?: RateLimitServiceOptions): this`
  - `create(): Application`
- `class Application`:
  - `static configure(options?: ApplicationOptions): ApplicationBuilder`
  - `static shutdown(): Promise<void>`
  - `isBootstrapped(): boolean`
  - `providers(): ProviderEntry[]`
  - `getContainer(): Container`
  - `bootstrap(): Promise<void>`
  - `shutdown(): Promise<void>`

### Event bus (`@vepr/core/events`)

- `EVENT_BUS: Token<IEventBus>` - `Symbol.for("vepr:kernel:event-bus")`.
- `eventBus: EventBus` - Global `globalThis`-backed `EventBus` instance.
- `SystemEvent<T>` - `{ type: string; payload: T; timestamp: number; source: string }`.
- `class EventBus implements IEventBus`:
  - `subscribe(eventType, subscriberId, handler): () => void` - Ignores duplicate `subscriberId` for the same `eventType` and returns an unsubscribe function.
  - `unsubscribe(eventType, subscriberId): void`
  - `once(eventType, handler, subscriberIdPrefix?): () => void` - Auto-unsubscribes before invoking `handler`.
  - `clearAll(): void`
  - `publish(eventType, payload, source = "system", options?: PublishOptions): Promise<void>` - Runs handlers concurrently with `Promise.all`. Rethrows `isControlFlowError` errors immediately; otherwise logs errors and only throws (single error or `AggregateError`) when `options.strict` is `true`.
  - `publishStrict(eventType, payload, source = "system"): Promise<void>`

### Errors and results (`@vepr/core/errors`)

- `type ErrorCode = "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "VALIDATION_ERROR" | "BAD_REQUEST" | "INTERNAL_SERVER_ERROR" | "CONFLICT" | "RATE_LIMITED"`
- `class AppError extends Error implements IAppError`:
  - Properties: `code`, `details`, `isAppError = true`.
  - Static factories: `BadRequest(message, details?)`, `Unauthorized(message?, details?)`, `Forbidden(message?, details?)`, `NotFound(message?, details?)`, `Conflict(message, details?)`, `RateLimited(message?, details?)`, `Internal(message?, details?)`, `Validation(message, details?)`.
  - `toJSON()` - Returns `{ success: false, error: { code, message, details } }`.
- `ok<T>(data: T): Result<T>` - Returns `{ success: true, data }`.
- `handleActionError(e: unknown, context?: string): Result<never>` - Rethrows `isControlFlowError(e)`; converts `AppError`, `Error`, or unknown values to `Result<never>`.
- `httpStatusForErrorCode(code: ErrorCode): number` - Maps `BAD_REQUEST` -> `400`, `UNAUTHORIZED` -> `401`, `FORBIDDEN` -> `403`, `NOT_FOUND` -> `404`, `CONFLICT` -> `409`, `VALIDATION_ERROR` -> `422`, `RATE_LIMITED` -> `429`, `INTERNAL_SERVER_ERROR` -> `500`.
- `isControlFlowError(err: unknown): boolean` - Detects `NEXT_REDIRECT` and `NEXT_NOT_FOUND` messages or digests.

### Configuration (`@vepr/core/config` and `@vepr/core/server`)

- `CONFIG_SERVICE: Token<IConfigService>` - `Symbol.for("vepr:kernel:config")`.
- `VEPR_CONFIG: Token<IVeprConfigProvider>` - `Symbol.for("vepr:kernel:vepr-config")`.
- `DEFAULT_CONFIG: VeprConfig` - `{}`.
- `class ConfigService implements IConfigService`:
  - Seeded with `process.env` in constructor.
  - `get<T = any>(key: string, defaultValue?: T): T`
  - `has(key: string): boolean`
  - `set(key: string, value: any): void`
  - `getAll(): Record<string, any>`
- `getVeprConfig(): Promise<VeprConfig>` (`@vepr/core/server`) - Server-only `jiti` loader checking `vepr.config.ts`, `vepr.config.mjs`, `vepr.config.js`, and `vepr.config` in `process.cwd()`. Caches in memory when `NODE_ENV === "production"`.
- `clearVeprConfigCache(): void` (`@vepr/core/server`)
- `VeprConfigProvider` (`@vepr/core/server`) - Implements `IVeprConfigProvider` by calling `getVeprConfig()`.

### HTTP ports and security (`@vepr/core/http`)

- `COOKIE_STORE: Token<ICookieStore>` - `Symbol.for("vepr:kernel:cookie-store")`.
- `REQUEST_CONTEXT: Token<IHttpRequestContext>` - `Symbol.for("vepr:kernel:request-context")`.
- `ICookieStore` - `get(name)`, `set(name, value, options?)`, `delete(name)`.
- `IHttpRequestContext` - `getHeader(name)`, `redirect(url): never`.
- `MemoryCookieStore`, `MemoryRequestContext` - In-memory implementations exported from `@vepr/core`. (`MemoryRequestContext.setHeader(name, value)` sets headers for tests; `redirect(url)` throws `AppError.BadRequest`.)
- `verifySameOrigin(request: Request | RequestLike): boolean` - Allows `GET`, `HEAD`, and `OPTIONS`; rejects `sec-fetch-site: cross-site`; compares `origin` host against `x-forwarded-host` or `host` when both are present.

### Cache (`@vepr/core/cache`)

- `CACHE_PROVIDER: Token<ICacheProvider>` - `Symbol.for("vepr:cache:provider")`.
- `ICacheProvider` - `get(key)`, `set(key, value, ttlSeconds?)`, `delete(key)`, `clear()`.
- `MemoryCacheProvider` - Default in-memory driver registered by `KernelServiceProvider` (override via `.withCache({ driver })` or `@vepr/cache-redis`).

### Job queue (`@vepr/core/queue`)

- `JOB_QUEUE: Token<IJobQueue>` - `Symbol.for("vepr:queue:job-queue")`.
- `IJobQueue` - `registerHandler(name, handler)`, `enqueue(name, payload, options?)`, `processNext()`, `drain()`, `getDeadLetters()`, `clear()`, `pendingCount()`.
- `MemoryJobQueue` - Default in-memory driver registered by `KernelServiceProvider` (override via `.withQueue({ driver })` or an external driver package such as `@vepr/queue-database` or `@vepr/queue-redis`).

### Rate limiting (`@vepr/core/rate-limit`)

- `RATE_LIMITER: Token<IRateLimiter>` - `Symbol.for("vepr:rate-limit:rate-limiter")`.
- `IRateLimiter` - `consume(key, options?)`, `reset(key)`.
- `MemoryRateLimiter` - Default fixed-window in-memory implementation registered by `KernelServiceProvider` (configure defaults via `.withRateLimit({ limit, windowMs })`).
- `assertRateLimit(limiter, key, options?): Promise<RateLimitResult>` - Consumes a token and throws `AppError.RateLimited` when exceeded.

### Validation (`@vepr/core/validation`)

- `validateInput<T>(schema, input): Promise<Result<T>>` - Validates input against a Zod-like `safeParse` schema, Standard Schema v1 validator, or custom function, returning `Result<T>`.
- `formDataToObject(formData): Record<string, string | string[]>` - Converts `FormData` into a plain object, preserving repeated keys as string arrays.

## Framework adapters

### Next.js (`@vepr/core/next`)

Register `NextTransportServiceProvider` to bind `COOKIE_STORE` to `NextCookieStore` and `REQUEST_CONTEXT` to `NextRequestContext`. Both dynamically import `next/headers` (`cookies()`, `headers()`) and `NextRequestContext.redirect()` delegates to `next/navigation`'s `redirect()` (rethrowing Next.js control-flow errors).

```ts
import { Application } from "@vepr/core";
import { NextTransportServiceProvider } from "@vepr/core/next";

export const app = Application.configure()
  .use(NextTransportServiceProvider)
  .create();
```

### Hono (`@vepr/core/hono`)

Register `HonoTransportServiceProvider` to bind `COOKIE_STORE` to `HonoCookieStore` and `REQUEST_CONTEXT` to `HonoRequestContext`, and mount `veprHonoMiddleware({ bootstrap })` in your Hono app so each request runs inside an `AsyncLocalStorage` context:

```ts
import { Hono } from "hono";
import { Application } from "@vepr/core";
import { HonoTransportServiceProvider, veprHonoMiddleware } from "@vepr/core/hono";

export const veprApp = Application.configure()
  .use(HonoTransportServiceProvider)
  .create();

const app = new Hono();
app.use("*", veprHonoMiddleware({ bootstrap: () => veprApp.bootstrap() }));
```

## Usage examples

### Defining a service provider and resolving dependencies

```ts
import {
  Application,
  Inject,
  Injectable,
  ServiceProvider,
} from "@vepr/core";

const GREETING = Symbol.for("app:greeting");

@Injectable()
class Greeter {
  constructor(@Inject(GREETING) private readonly prefix: string) {}

  greet(name: string) {
    return `${this.prefix}, ${name}!`;
  }
}

class GreetingProvider extends ServiceProvider {
  register(): void {
    this.container.register({
      token: GREETING,
      useValue: "Hello",
    });
    this.container.register({
      token: Greeter,
      useClass: Greeter,
    });
  }
}

const application = Application.configure()
  .isolated()
  .use(GreetingProvider)
  .create();

await application.bootstrap();
const greeter = await application.getContainer().resolve(Greeter);
console.log(greeter.greet("Vepr")); // "Hello, Vepr!"
await application.shutdown();
```
