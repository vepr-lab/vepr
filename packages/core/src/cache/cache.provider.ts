import type { Container } from "../ioc/container.js";
import { ServiceProvider } from "../ioc/service-provider.js";
import { CACHE_PROVIDER, type ICacheProvider } from "./contracts.js";
import { MemoryCacheProvider } from "./memory-cache.js";

export interface CacheServiceOptions {
  /** Custom {@link ICacheProvider} driver instance (defaults to {@link MemoryCacheProvider}). */
  driver?: ICacheProvider;
}

export class CacheServiceProvider extends ServiceProvider {
  constructor(
    container: Container,
    private readonly options: CacheServiceOptions = {},
  ) {
    super(container);
  }

  override register(): void {
    if (this.options.driver) {
      this.container.register({
        token: CACHE_PROVIDER,
        useValue: this.options.driver,
        singleton: true,
      });
      return;
    }

    if (!this.container.has(CACHE_PROVIDER)) {
      this.container.register({
        token: CACHE_PROVIDER,
        useClass: MemoryCacheProvider,
        singleton: true,
      });
    }
  }
}
