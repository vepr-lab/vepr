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
