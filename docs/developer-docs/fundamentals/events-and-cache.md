# Events and caching

`@vepr/core` provides both the asynchronous publish-subscribe `EventBus` (`EVENT_BUS`) and the key-value cache abstraction (`CACHE_PROVIDER`, `MemoryCacheProvider`). For distributed Redis caching, install `@vepr/cache-redis`.

## Domain events with `EventBus`

The `EventBus` decouples modules so a package (such as `@vepr/auth`) can broadcast domain events without knowing which listeners will react to them. Every subscriber is keyed by a unique `subscriberId` string, making subscriptions idempotent across Next.js Hot Module Replacement (HMR) reloads.

### Subscribing and publishing events

Resolve `EVENT_BUS` (or import the `eventBus` singleton) to subscribe handlers or publish events. `subscribe` takes three arguments (`eventType`, `subscriberId`, and `handler`) and returns an unsubscribe function:

```ts
import { app, EVENT_BUS } from "@vepr/core";

const eventBus = await app(EVENT_BUS);

// 1. Register an idempotent subscriber by subscriberId
const unsubscribe = eventBus.subscribe(
  "user:registered",
  "welcome-email-listener",
  async (event) => {
    console.log(
      `[${event.source}] User ${event.payload.email} registered at ${event.timestamp}`,
    );
  },
);

// 2. Publish an event (runs all registered handlers concurrently via Promise.all)
await eventBus.publish(
  "user:registered",
  { userId: 42, email: "ada@example.com" },
  "auth-service",
);

// 3. Remove the listener when no longer needed
unsubscribe();
```

### `IEventBus` methods

The `IEventBus` interface supports persistent subscriptions, one-time listeners, and both fault-tolerant and strict publishing modes:

| Method | Signature | Description |
| :--- | :--- | :--- |
| `subscribe` | `subscribe(eventType, subscriberId, handler): () => void` | Registers `handler` under `subscriberId` for `eventType`. If `subscriberId` is already registered for that event, it is a no-op and returns the unsubscribe function. |
| `once` | `once(eventType, handler, subscriberIdPrefix?): () => void` | Subscribes a handler that automatically unsubscribes itself before executing on the first matching event. |
| `unsubscribe` | `unsubscribe(eventType, subscriberId): void` | Removes the handler registered under `subscriberId` for `eventType`. |
| `publish` | `publish(eventType, payload, source?, options?): Promise<void>` | Dispatches `{ type, payload, timestamp, source }` to all subscribers concurrently. By default (`strict: false`), handler errors are logged via `console.error` without aborting other handlers. |
| `publishStrict` | `publishStrict(eventType, payload, source?): Promise<void>` | Equivalent to `publish(..., { strict: true })`. Rethrows the handler error if one subscriber fails, or an `AggregateError` if multiple subscribers fail. |
| `clearAll` | `clearAll(): void` | Removes all event listeners across all topics (useful in test teardown). |

<!-- prettier-ignore -->
> [!NOTE]
> Built-in system lifecycle events include `"system:ready"` (published at the end of `app.bootstrap()`) and `"system:stop"` (published during `app.shutdown()`).

### Typing custom events with `SystemEventsMap`

You can augment the `SystemEventsMap` interface from `@vepr/core` using TypeScript declaration merging so `eventBus.subscribe` and `eventBus.publish` infer payload types automatically:

```ts
// types/events.d.ts
import "@vepr/core";

declare module "@vepr/core" {
  interface SystemEventsMap {
    "user:registered": {
      userId: number;
      email: string;
    };
    "order:paid": {
      orderId: string;
      totalCents: number;
    };
  }
}
```

## Caching with `CACHE_PROVIDER`

The `CACHE_PROVIDER` port (`ICacheProvider`) provides an asynchronous key-value store with optional Time-To-Live (`ttlSeconds`) expiration. Packages such as `@vepr/settings` use `CACHE_PROVIDER` to cache database lookups transparently.

By default, `KernelServiceProvider` binds `CACHE_PROVIDER` to `MemoryCacheProvider`, an in-memory `Map`-backed store with lazy TTL expiration on read.

```ts
import { app, CACHE_PROVIDER } from "@vepr/core";

export async function getExchangeRates(): Promise<Record<string, number>> {
  const cache = await app(CACHE_PROVIDER);
  const cacheKey = "rates:usd";

  const cached = await cache.get<Record<string, number>>(cacheKey);
  if (cached) {
    return cached;
  }

  const freshRates = { EUR: 0.92, CAD: 1.36, GBP: 0.79 };

  // Cache for 300 seconds (5 minutes)
  await cache.set(cacheKey, freshRates, 300);

  return freshRates;
}
```

### Distributed Redis cache and custom `ICacheProvider` adapters

`@vepr/cache-redis` ships a `RedisCacheProvider` compatible with `ioredis`, `node-redis` wrappers, or any client exposing `get`, `set`, and `del`. Bind it to `CACHE_PROVIDER` in a `ServiceProvider` (or call `.withRedisCache()`) for multi-instance deployments:

```ts
import { CACHE_PROVIDER, ServiceProvider } from "@vepr/core";
import { RedisCacheProvider } from "@vepr/cache-redis";
import Redis from "ioredis";

export class DistributedCacheServiceProvider extends ServiceProvider {
  private client?: Redis;

  override register(): void {
    this.client = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379");

    this.container.register({
      token: CACHE_PROVIDER,
      useValue: new RedisCacheProvider(this.client, { prefix: "app:cache:" }),
      singleton: true,
    });
  }

  override async shutdown(): Promise<void> {
    await this.client?.quit();
  }
}
```

You can also implement `ICacheProvider` (`get`, `set`, `delete`, `clear`) directly to integrate custom edge KV stores.

## Next steps

Continue exploring the `@vepr/core` core subsystems:

- [Console and CLI commands](./cli.md) - Run built-in commands and author custom `Command` classes with `@vepr/core/cli`.
