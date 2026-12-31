# Cache & Queue Drivers

# Vepr Redis Cache Guide (`@vepr/cache-redis`)

`@vepr/cache-redis` provides the distributed Redis driver (`RedisCacheProvider`, `RedisCacheServiceProvider`) for `@vepr/core` cache (`CACHE_PROVIDER` / `ICacheProvider`).

## 1. Composition Root Setup

`RedisCacheServiceOptions` requires `{ client: IRedisCacheClient, prefix?: string }` (compatible with `ioredis`, `node-redis` wrappers, or Upstash clients; default `prefix` is `"vepr:"`):

```ts
import "@vepr/cache-redis";
import { app, Application, CACHE_PROVIDER } from "@vepr/core";
import Redis from "ioredis";

const redis = new Redis(process.env.REDIS_URL!);

export const application = Application.configure()
  .withRedisCache({
    client: redis,
    prefix: "myapp:",
  })
  .create();

const cache = await app(CACHE_PROVIDER);
await cache.set("stats:home", { count: 42 }, 60_000);
const cached = await cache.get<{ count: number }>("stats:home");
await cache.delete("stats:home");
```

---

# Vepr Database Queue Guide (`@vepr/queue-database`)

`@vepr/queue-database` provides a SQL-persisted `IJobQueue` driver (`DatabaseJobQueue`, `DatabaseQueueServiceProvider`) backed by `@vepr/orm` so queued application jobs are stored in your database.

## 1. Composition Root Setup

Import `@vepr/queue-database` in `lib/vepr.ts` after `DatabaseServiceProvider` and call `.withDatabaseQueue(options?)`:

```ts
import "@vepr/queue-database";
import { Application } from "@vepr/core";
import { DatabaseServiceProvider } from "@vepr/orm";

export const app = Application.configure()
  .use(DatabaseServiceProvider)
  .withDatabaseQueue()
  .create();
```

## 2. Registering Handlers & Enqueueing Jobs

Register handlers during `bootstrap()` on `JOB_QUEUE` and enqueue delayed or retried jobs:

```ts
import { JOB_QUEUE, type IJobQueue } from "@vepr/core";

export function registerPublishJob(queue: IJobQueue): void {
  queue.registerHandler<{ articleId: string }>(
    "article:publish",
    async (payload) => {
      // process persisted job
    },
  );
}

// In bootstrap():
const queue = await app.container.resolve(JOB_QUEUE);
registerPublishJob(queue);

// Enqueue from Server Actions or services:
await queue.enqueue(
  "article:publish",
  { articleId: "123" },
  { delayMs: 60_000, maxRetries: 2, backoffMs: 5_000 },
);
```

Manage persisted jobs via CLI: `bun vepr queue:work`, `bun vepr queue:drain`, `bun vepr queue:failed`, `bun vepr queue:clear`.

---

# Vepr Redis Queue Guide (`@vepr/queue-redis`)

`@vepr/queue-redis` provides the distributed Redis driver (`RedisJobQueue`, `RedisQueueServiceProvider`) for `@vepr/core` application job queues (`JOB_QUEUE` / `IJobQueue`).

## 1. Composition Root Setup

`RedisQueueServiceOptions` requires `{ client: IRedisQueueClient, prefix?: string }` (compatible with `ioredis` and standard Redis clients; default `prefix` is `"vepr:queue:"`):

```ts
import "@vepr/queue-redis";
import { app, Application, JOB_QUEUE } from "@vepr/core";
import Redis from "ioredis";

const redis = new Redis(process.env.REDIS_URL!);

export const application = Application.configure()
  .withRedisQueue({
    client: redis,
    prefix: "myapp:queue:",
  })
  .create();
```

## 2. Registering Handlers & Enqueueing Jobs

Resolve `JOB_QUEUE` after `await app.bootstrap()` to register handlers and enqueue jobs with delays and retries:

```ts
const queue = await app(JOB_QUEUE);
queue.registerHandler<{ email: string }>("mail:welcome", async (payload) => {
  // process job
});

await queue.enqueue(
  "mail:welcome",
  { email: "alice@example.com" },
  { delayMs: 30_000, maxRetries: 3, backoffMs: 5_000 },
);
```

Manage jobs via CLI: `bun vepr queue:work`, `bun vepr queue:drain`, `bun vepr queue:failed`, `bun vepr queue:clear`.
