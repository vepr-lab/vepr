# Background tasks, queues, and distributed cache

In high-traffic applications, deferring heavy computations, external API calls, and email delivery outside the HTTP request lifecycle keeps response times fast and reliable. This guide covers asynchronous task execution, event-driven decoupling, worker queue architectures, and distributed caching in Vepr.

## Request lifecycle and asynchronous tasks

In Next.js App Router applications, long-running asynchronous operations executed inside Server Actions or Route Handlers can delay HTTP responses or terminate prematurely when serverless functions exit. Next.js provides the `after()` API to schedule work that runs after the response is sent:

```ts
// app/actions/orders.ts
"use server";

import { after } from "next/server";
import { app } from "@/lib/vepr";
import { sendMail } from "@vepr/mail";

export async function placeOrder(orderData: FormData) {
  // 1. Process order within the active request
  const order = await saveOrderToDatabase(orderData);

  // 2. Schedule non-blocking work to run after response finishes
  after(async () => {
    await sendMail({
      to: order.customerEmail,
      subject: `Order Confirmation #${order.id}`,
      text: `Thank you for your order! Your confirmation code is ${order.code}.`,
    });
  });

  return { success: true, orderId: order.id };
}
```

## Decoupling with the kernel `EventBus`

`@vepr/core` provides an in-memory `EventBus` (`Token<IEventBus>`) that lets different subsystems react to domain events without coupling business logic to infrastructure delivery:

```ts
// lib/services/order.service.ts
import { EVENT_BUS, type IEventBus, Inject } from "@vepr/core";

export class OrderService {
  constructor(@Inject(EVENT_BUS) private bus: IEventBus) {}

  async completeOrder(order: any): Promise<void> {
    // Save order
    await order.save();

    // Publish domain event
    await this.bus.publish("order:completed", {
      orderId: order.id,
      amount: order.total,
      customerId: order.customerId,
    });
  }
}
```

Listeners subscribe to domain topics in a `ServiceProvider.boot()` method or plugin initializer:

```ts
// lib/providers/notification.provider.ts
import { EVENT_BUS, type IEventBus, ServiceProvider } from "@vepr/core";
import { sendMail } from "@vepr/mail";

export class NotificationServiceProvider extends ServiceProvider {
  register(): void {}

  async boot(): Promise<void> {
    const bus = this.container.resolve<IEventBus>(EVENT_BUS);

    bus.subscribe("order:completed", async (payload: any) => {
      await sendMail({
        to: "sales@example.com",
        subject: `New Order Received #${payload.orderId}`,
        text: `Order total: $${payload.amount}`,
      });
    });
  }
}
```

## Built-in job queue (`@vepr/core/queue`)

For single-instance deployments, local development, and automated tests, `@vepr/core` provides `IJobQueue` (`JOB_QUEUE`) and `MemoryJobQueue` out of the box with delayed execution, automatic retries, and dead-letter capture:

```ts
import { MemoryJobQueue } from "@vepr/core";

const queue = new MemoryJobQueue();

queue.registerHandler<{ orderId: string }>("send-receipt", async (payload) => {
  await sendReceiptEmail(payload.orderId);
});

await queue.enqueue(
  "send-receipt",
  { orderId: "ord_123" },
  { maxRetries: 3, backoffMs: 1000, delayMs: 250 },
);

// Process all eligible jobs in the queue
await queue.drain();

// Inspect jobs that exhausted maxRetries
const failedJobs = queue.getDeadLetters();
```

When your application uses `@vepr/orm` (SQLite, PostgreSQL, or MySQL) and you do not want to operate a separate Redis instance, install `@vepr/queue-database` and enable `DatabaseJobQueue` with `.withDatabaseQueue()`:

```ts
import { DatabaseServiceProvider } from "@vepr/orm";
import { Application } from "@vepr/core";
import "@vepr/queue-database";

export const app = Application.configure()
  .use(DatabaseServiceProvider)
  .withDatabaseQueue()
  .create();
```

You can also bind `RedisCacheProvider` (`@vepr/cache-redis`) and `RedisJobQueue` (`@vepr/queue-redis`) to share cache and job queues across instances using any Redis-compatible client (such as `ioredis`):

```ts
import { CACHE_PROVIDER, container, JOB_QUEUE } from "@vepr/core";
import { RedisCacheProvider } from "@vepr/cache-redis";
import { RedisJobQueue } from "@vepr/queue-redis";

container.register({
  token: CACHE_PROVIDER,
  useValue: new RedisCacheProvider(redisClient, { prefix: "app:" }),
  singleton: true,
});

container.register({
  token: JOB_QUEUE,
  useValue: new RedisJobQueue(redisClient, { prefix: "app:queue:" }),
  singleton: true,
});
```

## Production queue architecture (BullMQ and Redis)

When your application scales beyond a single server or handles spikes of intensive jobs (such as image resizing, PDF invoice rendering, or batch webhook dispatching), we recommend delegating tasks to a dedicated Redis-backed queue like BullMQ.

### Defining a queue service provider

Encapsulate your queue client in a custom `ServiceProvider` and register it in `lib/vepr.ts`:

```ts
// lib/providers/queue.provider.ts
import { ServiceProvider, type Token } from "@vepr/core";
import { Queue } from "bullmq";

export interface IJobQueue {
  add(name: string, data: Record<string, any>): Promise<void>;
}

export const JOB_QUEUE: Token<IJobQueue> = Symbol.for("app:job-queue");

export class QueueServiceProvider extends ServiceProvider {
  private queue?: Queue;

  register(): void {
    const connection = {
      host: process.env.REDIS_HOST ?? "127.0.0.1",
      port: Number(process.env.REDIS_PORT ?? 6379),
    };

    this.queue = new Queue("vepr-jobs", { connection });

    this.container.singleton<IJobQueue>(JOB_QUEUE, {
      add: async (name, data) => {
        await this.queue?.add(name, data, {
          attempts: 3,
          backoff: { type: "exponential", delay: 2000 },
        });
      },
    });
  }

  async shutdown(): Promise<void> {
    await this.queue?.close();
  }
}
```

### Running dedicated worker processes

Create a dedicated worker entry point in `workers/index.ts` that runs as a separate Node.js or Bun process:

```ts
// workers/index.ts
import { Worker } from "bullmq";
import { app } from "../lib/vepr";
import { sendMail } from "@vepr/mail";

await app.bootstrap();

const worker = new Worker(
  "vepr-jobs",
  async (job) => {
    switch (job.name) {
      case "send-welcome-email":
        await sendMail({
          to: job.data.email,
          subject: "Welcome to Vepr",
          text: `Welcome, ${job.data.username}!`,
        });
        break;
      default:
        console.warn(`Unknown job name: ${job.name}`);
    }
  },
  {
    connection: {
      host: process.env.REDIS_HOST ?? "127.0.0.1",
      port: Number(process.env.REDIS_PORT ?? 6379),
    },
  },
);

console.log("Worker listening for background jobs...");
```

Run this process alongside your Next.js application using Docker, PM2, or a Kubernetes worker deployment.

## Distributed caching with `RedisCacheProvider`

By default, `@vepr/core` registers `MemoryCacheProvider`, storing cached entries in process memory. In serverless or multi-container deployments where multiple replicas serve incoming requests, bind `RedisCacheProvider` from `@vepr/cache-redis` (or a custom `ICacheProvider`) to `CACHE_PROVIDER` so cached entries and invalidations (such as `@vepr/settings`) synchronize across instances.

### Wiring `RedisCacheProvider` in a `ServiceProvider`

Pass your Redis client (such as `ioredis`) to `RedisCacheProvider` and manage graceful teardown in `shutdown()`:

```ts
// lib/cache/redis-cache.provider.ts
import { CACHE_PROVIDER, ServiceProvider } from "@vepr/core";
import { RedisCacheProvider } from "@vepr/cache-redis";
import Redis from "ioredis";

export class DistributedCacheServiceProvider extends ServiceProvider {
  private redisClient?: Redis;

  override register(): void {
    const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
    this.redisClient = new Redis(redisUrl);

    this.container.register({
      token: CACHE_PROVIDER,
      useValue: new RedisCacheProvider(this.redisClient, { prefix: "vepr:" }),
      singleton: true,
    });
  }

  override async shutdown(): Promise<void> {
    await this.redisClient?.quit();
  }
}
```

### Registering in `lib/vepr.ts`

Register `DistributedCacheServiceProvider` in your composition root before services that consume cache:

```ts
// lib/vepr.ts
import { DatabaseServiceProvider } from "@vepr/orm";
import { Application } from "@vepr/core";
import { SettingsServiceProvider } from "@vepr/settings";
import { DistributedCacheServiceProvider } from "./cache/redis-cache.provider";

export const app = Application.configure()
  .use(DistributedCacheServiceProvider)
  .use(DatabaseServiceProvider)
  .use(SettingsServiceProvider)
  .create();
```

Because `@vepr/settings` resolves `CACHE_PROVIDER` from the container, all settings updates automatically invalidate across every connected instance.
