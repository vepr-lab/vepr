# @vepr/queue-redis

Redis driver (`RedisJobQueue`) for the `@vepr/core` background job queue port (`IJobQueue`, `JOB_QUEUE`).

## Installation

```bash
bun add @vepr/queue-redis @vepr/core
```

## Usage

```ts
import { Application } from "@vepr/core";
import "@vepr/queue-redis";

export const app = Application.configure()
  .withRedisQueue({ client: redisClient, prefix: "vepr:queue:" })
  .create();
```

## Configuration

`RedisQueueServiceOptions`:

- `client`: Redis-compatible client.
- `prefix`: key prefix (default `vepr:queue:`).

## API

- `RedisJobQueue` implements `IJobQueue` (enqueue, registerHandler, processNext, drain, getDeadLetters, clear, pendingCount).
- `withRedisQueue(options)` registers `RedisQueueServiceProvider`.

## Limitations

- Requires a Redis client with list operations support.