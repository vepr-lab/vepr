import {
  type CacheServiceOptions,
  CacheServiceProvider,
} from "../cache/cache.provider.js";
import { isControlFlowError } from "../errors/control-flow.js";
import { eventBus } from "../events/event-bus.js";
import { Container, container as globalContainer } from "../ioc/container.js";
import { ServiceProvider } from "../ioc/service-provider.js";
import {
  type QueueServiceOptions,
  QueueServiceProvider,
} from "../queue/queue.provider.js";
import {
  type RateLimitServiceOptions,
  RateLimitServiceProvider,
} from "../rate-limit/rate-limit.provider.js";

export type ProviderEntry =
  | (new (
      c: Container,
    ) => ServiceProvider)
  | ((c: Container) => ServiceProvider)
  | ServiceProvider;

export interface ApplicationOptions {
  /**
   * Custom IoC container for this application instance.
   * Passing a container automatically isolates bootstrap state to this instance.
   */
  container?: Container;
  /**
   * When true, creates a dedicated IoC container and instance-scoped bootstrap
   * state instead of sharing global singleton state on `globalThis`.
   */
  isolated?: boolean;
}

const COMMANDS_TOKEN = Symbol.for("vepr:kernel:commands");

async function collectProviderCommands(
  providers: ServiceProvider[],
  targetContainer: Container,
): Promise<void> {
  if (!targetContainer.has(COMMANDS_TOKEN)) return;

  const commandRegistry = await targetContainer.resolve<{
    register(entry: unknown[]): void;
  }>(COMMANDS_TOKEN);

  for (const provider of providers) {
    if (!provider.commands) continue;

    const declared = await provider.commands();
    if (declared.length > 0) commandRegistry.register(declared);
  }
}

export class ApplicationBuilder {
  protected customProviders: ProviderEntry[] = [];
  protected options: ApplicationOptions = {};

  constructor(options: ApplicationOptions = {}) {
    this.options = { ...options };
  }

  /**
   * Bind a custom IoC container to the created Application (implies isolation).
   */
  public withContainer(customContainer: Container): this {
    this.options.container = customContainer;
    this.options.isolated = true;
    return this;
  }

  /**
   * Isolate the created Application with its own IoC container and bootstrap state.
   */
  public isolated(enabled = true): this {
    this.options.isolated = enabled;
    return this;
  }

  /**
   * Register a custom ServiceProvider.
   */
  public use(provider: ProviderEntry): this {
    this.customProviders.push(provider);
    return this;
  }

  /**
   * Alias for use().
   */
  public with(provider: ProviderEntry): this {
    return this.use(provider);
  }

  public withProviders(providers: ProviderEntry[]): this {
    this.customProviders.push(...providers);
    return this;
  }

  /**
   * Configure the cache provider (defaults to {@link MemoryCacheProvider}).
   */
  public withCache(options: CacheServiceOptions = {}): this {
    return this.use((c) => new CacheServiceProvider(c, options));
  }

  /**
   * Configure the background job queue (defaults to {@link MemoryJobQueue}).
   */
  public withQueue(options: QueueServiceOptions = {}): this {
    return this.use((c) => new QueueServiceProvider(c, options));
  }

  /**
   * Configure fixed-window rate limiting (defaults to {@link MemoryRateLimiter}).
   */
  public withRateLimit(options: RateLimitServiceOptions = {}): this {
    return this.use((c) => new RateLimitServiceProvider(c, options));
  }

  public create(): Application {
    return new Application(this.customProviders, this.options);
  }
}

export class Application {
  public readonly container: Container;
  private readonly isIsolated: boolean;
  private _bootstrapped = false;
  private _bootstrappingPromise: Promise<void> | null = null;
  private _activeProviders: ServiceProvider[] = [];

  constructor(
    private readonly providerEntries: ProviderEntry[],
    options: ApplicationOptions = {},
  ) {
    this.isIsolated = Boolean(options.isolated || options.container);
    this.container =
      options.container ??
      (this.isIsolated ? new Container() : globalContainer);
  }

  public static configure(options?: ApplicationOptions): ApplicationBuilder {
    return new ApplicationBuilder(options);
  }

  public isBootstrapped(): boolean {
    if (this.isIsolated) {
      return this._bootstrapped;
    }
    return Boolean((globalThis as any).__VEPR_BOOTSTRAPPED__);
  }

  /**
   * The providers this application was configured with.
   *
   * Read-only copy: a console needs to inspect the composition root of an
   * existing application without mutating it.
   */
  public providers(): ProviderEntry[] {
    return [...this.providerEntries];
  }

  public getContainer(): Container {
    return this.container;
  }

  public async bootstrap(): Promise<void> {
    if (typeof window !== "undefined") return;

    if (
      process.env.NEXT_PHASE === "phase-production-build" ||
      process.env.SKIP_VEPR_INIT === "true"
    ) {
      return;
    }

    const g = globalThis as any;

    if (this.isIsolated) {
      if (this._bootstrapped) return;
      if (this._bootstrappingPromise) return this._bootstrappingPromise;
    } else {
      if (g.__VEPR_BOOTSTRAPPED__) return;
      if (g.__VEPR_BOOTSTRAPPING_PROMISE__) {
        return g.__VEPR_BOOTSTRAPPING_PROMISE__;
      }
    }

    const runBootstrap = (async () => {
      const verboseBootstrap =
        typeof process === "undefined" ||
        process.env.VEPR_CLI !== "1" ||
        process.env.DEBUG === "1";

      try {
        if (verboseBootstrap) {
          console.log("[vepr:bootstrap] Starting system initialization...");
        }

        const { KernelServiceProvider } = await import(
          "../providers/kernel.provider.js"
        );
        const entries = [KernelServiceProvider, ...this.providerEntries];
        const providers: ServiceProvider[] = [];
        const seenConstructors = new Set<any>();

        for (const entry of entries) {
          let providerInstance: ServiceProvider | null = null;
          let constructorRef: any = null;

          if (entry instanceof ServiceProvider) {
            providerInstance = entry;
            constructorRef = entry.constructor;
          } else if (
            typeof entry === "function" &&
            entry.prototype instanceof ServiceProvider
          ) {
            constructorRef = entry;
            providerInstance = new (entry as any)(this.container);
          } else if (typeof entry === "function") {
            providerInstance = (entry as any)(this.container);
            if (providerInstance) {
              constructorRef = providerInstance.constructor;
            }
          }

          if (providerInstance) {
            if (constructorRef && seenConstructors.has(constructorRef)) {
              continue;
            }
            if (constructorRef) {
              seenConstructors.add(constructorRef);
            }
            providers.push(providerInstance);
          }
        }

        for (const provider of providers) {
          await provider.register();
        }

        // Commands declared by providers are collected between the register and
        // boot passes: declarations run first, so a provider that registers
        // dynamically from `boot()` can still override them.
        await collectProviderCommands(providers, this.container);

        for (const provider of providers) {
          if (provider.boot) {
            await provider.boot();
          }
        }

        if (this.isIsolated) {
          this._bootstrapped = true;
          this._bootstrappingPromise = null;
          this._activeProviders = providers;
        } else {
          g.__VEPR_BOOTSTRAPPED__ = true;
          g.__VEPR_BOOTSTRAPPING_PROMISE__ = null;
          g.__VEPR_ACTIVE_PROVIDERS__ = providers;
        }

        if (verboseBootstrap) {
          console.log("[vepr:bootstrap] System initialized successfully.");
        }
        await eventBus.publish("system:ready", {});
      } catch (error: any) {
        if (this.isIsolated) {
          this._bootstrapped = false;
          this._bootstrappingPromise = null;
        } else {
          g.__VEPR_BOOTSTRAPPED__ = undefined;
          g.__VEPR_BOOTSTRAPPING_PROMISE__ = null;
        }

        if (isControlFlowError(error)) {
          throw error;
        }

        console.error(
          "[vepr:bootstrap] Critical error during system initialization:",
          error,
        );
        throw error;
      }
    })();

    if (this.isIsolated) {
      this._bootstrappingPromise = runBootstrap;
    } else {
      g.__VEPR_BOOTSTRAPPING_PROMISE__ = runBootstrap;
    }

    return runBootstrap;
  }

  public async shutdown(): Promise<void> {
    const g = globalThis as any;
    const providers: ServiceProvider[] = this.isIsolated
      ? this._activeProviders
      : g.__VEPR_ACTIVE_PROVIDERS__ || [];

    for (let i = providers.length - 1; i >= 0; i--) {
      const provider = providers[i];
      if (provider && typeof provider.shutdown === "function") {
        try {
          await provider.shutdown();
        } catch (err: any) {
          console.warn(
            `[vepr:shutdown] Error shutting down provider ${provider.constructor?.name}:`,
            err?.message || err,
          );
        }
      }
    }

    try {
      await eventBus.publish("system:stop", {});
    } catch {}

    if (this.isIsolated) {
      this._bootstrapped = false;
      this._bootstrappingPromise = null;
      this._activeProviders = [];
      this.container.reset();
    } else {
      delete g.__VEPR_BOOTSTRAPPED__;
      delete g.__VEPR_BOOTSTRAPPING_PROMISE__;
      g.__VEPR_ACTIVE_PROVIDERS__ = [];
    }
  }

  public static async shutdown(): Promise<void> {
    const app = new Application([]);
    await app.shutdown();
  }
}
