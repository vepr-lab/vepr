import { CACHE_PROVIDER } from "../cache/contracts.js";
import { MemoryCacheProvider } from "../cache/memory-cache.js";
import type { CommandEntry } from "../cli/command.js";
import { CONFIG_SERVICE, ConfigService, VEPR_CONFIG } from "../config/index.js";
import { VeprConfigProvider } from "../config/vepr-config.provider.js";
import { EVENT_BUS, EventBus, eventBus } from "../events/index.js";
import {
  COOKIE_STORE,
  MemoryCookieStore,
  MemoryRequestContext,
  REQUEST_CONTEXT,
} from "../http/index.js";
import { ServiceProvider } from "../ioc/service-provider.js";
import { createQueueCommands } from "../queue/commands/index.js";
import { JOB_QUEUE } from "../queue/contracts.js";
import { MemoryJobQueue } from "../queue/memory-queue.js";
import { RATE_LIMITER } from "../rate-limit/contracts.js";
import { MemoryRateLimiter } from "../rate-limit/memory-rate-limiter.js";

export class KernelServiceProvider extends ServiceProvider {
  override commands(): CommandEntry[] {
    return createQueueCommands();
  }

  register(): void {
    this.container.register({
      token: EventBus,
      useValue: eventBus,
      singleton: true,
    });

    this.container.register({
      token: EVENT_BUS,
      useValue: eventBus,
      singleton: true,
    });

    this.container.register({
      token: ConfigService,
      useClass: ConfigService,
      singleton: true,
    });

    this.container.register({
      token: CONFIG_SERVICE,
      useClass: ConfigService,
      singleton: true,
    });

    // IVeprConfigProvider port → the jiti `vepr.config.ts` adapter
    this.container.register({
      token: VEPR_CONFIG,
      useClass: VeprConfigProvider,
      singleton: true,
    });

    // ICookieStore / IHttpRequestContext ports → fallback to in-memory transport
    // Next.js applications register NextTransportServiceProvider from '@vepr/core/next'
    if (!this.container.has(COOKIE_STORE)) {
      this.container.register({
        token: COOKIE_STORE,
        useClass: MemoryCookieStore,
        singleton: true,
      });
    }

    if (!this.container.has(REQUEST_CONTEXT)) {
      this.container.register({
        token: REQUEST_CONTEXT,
        useClass: MemoryRequestContext,
        singleton: true,
      });
    }

    if (!this.container.has(JOB_QUEUE)) {
      this.container.register({
        token: JOB_QUEUE,
        useClass: MemoryJobQueue,
        singleton: true,
      });
    }

    if (!this.container.has(RATE_LIMITER)) {
      this.container.register({
        token: RATE_LIMITER,
        useClass: MemoryRateLimiter,
        singleton: true,
      });
    }

    if (!this.container.has(CACHE_PROVIDER)) {
      this.container.register({
        token: CACHE_PROVIDER,
        useClass: MemoryCacheProvider,
        singleton: true,
      });
    }
  }

  async boot(): Promise<void> {
    try {
      if (
        this.container.has(VEPR_CONFIG) &&
        this.container.has(ConfigService)
      ) {
        const configProvider = await this.container.resolve(VEPR_CONFIG);
        const veprConfig = await configProvider.get();
        const configService = await this.container.resolve(ConfigService);
        for (const [key, value] of Object.entries(veprConfig)) {
          if (value !== undefined) {
            configService.set(key, value);
          }
        }
      }
    } catch (_e) {
      // Configuration fallback
    }

    if (
      typeof process === "undefined" ||
      process.env.VEPR_CLI !== "1" ||
      process.env.DEBUG === "1"
    ) {
      console.log("[vepr:kernel] Kernel initialized successfully. ");
    }
  }
}
