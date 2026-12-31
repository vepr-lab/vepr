import { describe, expect, it } from "vitest";
import {
  AppError,
  Application,
  assertRateLimit,
  type IRateLimiter,
  MemoryRateLimiter,
  RATE_LIMITER,
} from "../src/index.js";

describe("MemoryRateLimiter and assertRateLimit", () => {
  it("allows requests within limit and throws AppError.RateLimited when exceeded", async () => {
    const limiter = new MemoryRateLimiter({ limit: 2, windowMs: 10_000 });

    const r1 = await assertRateLimit(limiter, "ip:1.2.3.4");
    expect(r1.remaining).toBe(1);

    const r2 = await assertRateLimit(limiter, "ip:1.2.3.4");
    expect(r2.remaining).toBe(0);

    const err = await assertRateLimit(limiter, "ip:1.2.3.4").catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).code).toBe("RATE_LIMITED");

    await limiter.reset("ip:1.2.3.4");
    const r3 = await assertRateLimit(limiter, "ip:1.2.3.4");
    expect(r3.allowed).toBe(true);
  });
});

describe("RateLimitServiceProvider and ApplicationBuilder.withRateLimit()", () => {
  it("registers MemoryRateLimiter out-of-the-box via KernelServiceProvider", async () => {
    const app = Application.configure().isolated().create();
    await app.bootstrap();

    const limiter = await app.container.resolve<IRateLimiter>(RATE_LIMITER);
    expect(limiter).toBeInstanceOf(MemoryRateLimiter);
    await app.shutdown();
  });

  it("registers MemoryRateLimiter with custom options via withRateLimit()", async () => {
    const app = Application.configure()
      .isolated()
      .withRateLimit({ limit: 3, windowMs: 5_000 })
      .create();
    await app.bootstrap();

    const limiter = await app.container.resolve<IRateLimiter>(RATE_LIMITER);
    expect(limiter).toBeInstanceOf(MemoryRateLimiter);

    const res = await limiter.consume("ip:127.0.0.1");
    expect(res.limit).toBe(3);
    expect(res.remaining).toBe(2);
    await app.shutdown();
  });
});
