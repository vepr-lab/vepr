import { describe, expect, it } from "vitest";
import {
  Application,
  CACHE_PROVIDER,
  type ICacheProvider,
  MemoryCacheProvider,
} from "../src/index.js";

describe("MemoryCacheProvider", () => {
  it("returns null for non-existent keys", async () => {
    const cache = new MemoryCacheProvider();
    expect(await cache.get("missing")).toBeNull();
  });

  it("stores and retrieves values", async () => {
    const cache = new MemoryCacheProvider();
    await cache.set("user:1", { id: 1, name: "Alice" });

    const user = await cache.get<{ id: number; name: string }>("user:1");
    expect(user).toEqual({ id: 1, name: "Alice" });
  });

  it("deletes individual keys", async () => {
    const cache = new MemoryCacheProvider();
    await cache.set("key1", "val1");
    await cache.delete("key1");

    expect(await cache.get("key1")).toBeNull();
  });

  it("clears all keys", async () => {
    const cache = new MemoryCacheProvider();
    await cache.set("k1", 1);
    await cache.set("k2", 2);

    await cache.clear();

    expect(await cache.get("k1")).toBeNull();
    expect(await cache.get("k2")).toBeNull();
  });

  it("expires keys when TTL has elapsed", async () => {
    const cache = new MemoryCacheProvider();
    await cache.set("expiring", "temporary", 0.05);

    expect(await cache.get("expiring")).toBe("temporary");

    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(await cache.get("expiring")).toBeNull();
  });
});

describe("CacheServiceProvider and ApplicationBuilder.withCache()", () => {
  it("registers MemoryCacheProvider out-of-the-box via KernelServiceProvider", async () => {
    const app = Application.configure().isolated().create();
    await app.bootstrap();

    const cache = await app.container.resolve<ICacheProvider>(CACHE_PROVIDER);
    expect(cache).toBeInstanceOf(MemoryCacheProvider);
    await app.shutdown();
  });

  it("registers a custom driver when passed to withCache({ driver })", async () => {
    const customCache = new MemoryCacheProvider();
    const app = Application.configure()
      .isolated()
      .withCache({ driver: customCache })
      .create();
    await app.bootstrap();

    const cache = await app.container.resolve<ICacheProvider>(CACHE_PROVIDER);
    expect(cache).toBe(customCache);
    await app.shutdown();
  });
});
