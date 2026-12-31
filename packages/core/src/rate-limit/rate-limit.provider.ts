import type { Container } from "../ioc/container.js";
import { ServiceProvider } from "../ioc/service-provider.js";
import { RATE_LIMITER, type RateLimitOptions } from "./contracts.js";
import { MemoryRateLimiter } from "./memory-rate-limiter.js";

export interface RateLimitServiceOptions {
  /** Default maximum requests allowed per window (default: `60`). */
  limit?: number;
  /** Default window duration in milliseconds (default: `60000`). */
  windowMs?: number;
}

export class RateLimitServiceProvider extends ServiceProvider {
  constructor(
    container: Container,
    private readonly options: RateLimitServiceOptions = {},
  ) {
    super(container);
  }

  override register(): void {
    const defaultOptions: RateLimitOptions = {
      limit: this.options.limit ?? 60,
      windowMs: this.options.windowMs ?? 60_000,
    };

    this.container.register({
      token: RATE_LIMITER,
      useFactory: () => new MemoryRateLimiter(defaultOptions),
      singleton: true,
    });
  }
}
