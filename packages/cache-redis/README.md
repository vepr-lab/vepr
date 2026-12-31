# @vepr/cache-redis

Redis driver (`RedisCacheProvider`) for the `@vepr/core` cache port (`ICacheProvider`, `CACHE_PROVIDER`).

## Installation

```bash
bun add @vepr/cache-redis @vepr/core
```

## Usage

```ts
import { Application } from "@vepr/core";
import "@vepr/cache-redis";

export const app = Application.configure()
  .withRedisCache({ client: redisClient, prefix: "vepr:" })
  .create();
```
