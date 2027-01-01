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

## Configuration

`RedisCacheServiceOptions`:

- `client`: Redis-compatible client implementing `IRedisCacheClient` (get, set, del, optional keys).
- `prefix`: key prefix (default `vepr:`).

## API

- `RedisCacheProvider` implements `ICacheProvider` (get, set, delete, clear).
- `withRedisCache(options)` registers `RedisCacheServiceProvider`.

## Limitations

- `clear()` requires the client to support `keys(pattern)`; otherwise it is a no-op.