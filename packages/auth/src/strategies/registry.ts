import type {
  AuthStrategy,
  AuthStrategyCapabilities,
  AuthStrategyContext,
  AuthStrategyId,
} from "./contracts.js";

interface StrategyEntry {
  strategy: AuthStrategy;
  enabled: boolean;
  initialized: boolean;
}

export interface StrategyInitializeOptions {
  /** Extra filter consulted after the entry-level enabled flag. */
  isEnabled?: (id: string, strategy: AuthStrategy) => boolean;
  /** Resolves the strategy-specific configuration passed to initialize(). */
  getStrategyConfig?: (
    id: string,
    strategy: AuthStrategy,
  ) => Record<string, any>;
}

export class AuthStrategyInitError extends Error {
  constructor(
    public readonly strategyId: string,
    cause: unknown,
  ) {
    super(
      `Failed to initialize auth strategy "${strategyId}": ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
    );
    this.name = "AuthStrategyInitError";
    this.cause = cause;
  }
}

/**
 * Registry of authentication strategies. Identifiers are open strings so
 * applications and external packages can add strategies without changing
 * the engine.
 */
export class AuthStrategyRegistry {
  private entries = new Map<string, StrategyEntry>();

  public register(
    strategy: AuthStrategy,
    options?: { enabled?: boolean },
  ): void;
  public register(
    id: AuthStrategyId,
    strategy: AuthStrategy,
    options?: { enabled?: boolean },
  ): void;
  public register(
    idOrStrategy: AuthStrategyId | AuthStrategy,
    maybeStrategyOrOptions?: AuthStrategy | { enabled?: boolean },
    maybeOptions?: { enabled?: boolean },
  ): void {
    let id: string;
    let strategy: AuthStrategy;
    let options: { enabled?: boolean } | undefined;
    if (typeof idOrStrategy === "string") {
      if (!maybeStrategyOrOptions || !("id" in maybeStrategyOrOptions)) {
        throw new Error(
          `[AuthStrategyRegistry] Strategy must be provided for ID "${idOrStrategy}".`,
        );
      }
      const provided = maybeStrategyOrOptions as AuthStrategy;
      if (provided.id !== idOrStrategy) {
        throw new Error(
          `[AuthStrategyRegistry] Strategy id mismatch: registered as "${idOrStrategy}" but strategy.id is "${provided.id}".`,
        );
      }
      id = idOrStrategy;
      strategy = provided;
      options = maybeOptions;
    } else {
      id = idOrStrategy.id;
      strategy = idOrStrategy;
      options = maybeStrategyOrOptions as { enabled?: boolean } | undefined;
    }

    if (!id) {
      throw new Error("[AuthStrategyRegistry] Strategy id must not be empty.");
    }
    if (this.entries.has(id)) {
      throw new Error(
        `[AuthStrategyRegistry] Strategy "${id}" is already registered.`,
      );
    }
    this.entries.set(id, {
      strategy,
      enabled: options?.enabled ?? true,
      initialized: false,
    });
  }

  /**
   * Replaces an existing strategy, disposing the previous instance when it
   * was initialized. Used during a repeated provider boot.
   */
  public async replace(
    strategy: AuthStrategy,
    options?: { enabled?: boolean },
  ): Promise<void> {
    const existing = this.entries.get(strategy.id);
    if (existing) {
      if (existing.initialized && existing.strategy.dispose) {
        await existing.strategy.dispose();
      }
      this.entries.delete(strategy.id);
    }
    this.register(strategy, options);
  }

  public unregister(id: string): boolean {
    const entry = this.entries.get(id);
    if (!entry) return false;
    if (entry.initialized && entry.strategy.dispose) {
      Promise.resolve(entry.strategy.dispose()).catch((error) => {
        console.error(`[vepr:auth] Failed to dispose strategy "${id}":`, error);
      });
    }
    this.entries.delete(id);
    return true;
  }

  public get<T extends AuthStrategy = AuthStrategy>(id: string): T | undefined {
    return this.entries.get(id)?.strategy as T | undefined;
  }

  public require<T extends AuthStrategy = AuthStrategy>(id: string): T {
    const entry = this.entries.get(id);
    if (!entry) {
      throw new Error(
        `[AuthStrategyRegistry] Strategy "${id}" is not registered.`,
      );
    }
    return entry.strategy as T;
  }

  public has(id: string): boolean {
    return this.entries.has(id);
  }

  public isEnabled(id: string): boolean {
    return this.entries.get(id)?.enabled ?? false;
  }

  public isInitialized(id: string): boolean {
    return this.entries.get(id)?.initialized ?? false;
  }

  public list(): AuthStrategy[] {
    return Array.from(this.entries.values()).map((e) => e.strategy);
  }

  public listEnabled(): AuthStrategy[] {
    return Array.from(this.entries.values())
      .filter((e) => e.enabled)
      .map((e) => e.strategy);
  }

  public capabilities(id: string): AuthStrategyCapabilities | undefined {
    return this.entries.get(id)?.strategy.capabilities;
  }

  public hasCapability(id: string, capability: string): boolean {
    const caps = this.capabilities(id);
    if (!caps) return false;
    const value = caps[capability];
    return value === true || (Array.isArray(value) && value.length > 0);
  }

  /**
   * Initializes all enabled strategies in registration order. A failure stops
   * initialization and rejects with `AuthStrategyInitError`.
   */
  public async initialize(
    context: AuthStrategyContext,
    options?: StrategyInitializeOptions,
  ): Promise<void> {
    for (const [id, entry] of this.entries.entries()) {
      const extra = options?.isEnabled
        ? options.isEnabled(id, entry.strategy)
        : true;
      entry.enabled = entry.enabled && extra;
      if (!entry.enabled) {
        entry.initialized = false;
        continue;
      }
      try {
        const strategyContext = options?.getStrategyConfig
          ? {
              ...context,
              strategyConfig: options.getStrategyConfig(id, entry.strategy),
            }
          : context;
        await entry.strategy.initialize(strategyContext);
        entry.initialized = true;
      } catch (error) {
        entry.initialized = false;
        throw new AuthStrategyInitError(id, error);
      }
    }
  }

  public async disposeAll(): Promise<void> {
    for (const [id, entry] of Array.from(this.entries.entries()).reverse()) {
      if (entry.initialized && entry.strategy.dispose) {
        try {
          await entry.strategy.dispose();
        } catch (error) {
          console.error(
            `[vepr:auth] Failed to dispose strategy "${id}":`,
            error,
          );
        }
      }
      entry.initialized = false;
    }
  }

  public clear(): void {
    this.entries.clear();
  }
}

const globalForStrategies = globalThis as unknown as {
  __VEPR_AUTH_STRATEGY_REGISTRY__?: AuthStrategyRegistry;
};

export const authStrategyRegistry: AuthStrategyRegistry =
  globalForStrategies.__VEPR_AUTH_STRATEGY_REGISTRY__ ??
  new AuthStrategyRegistry();

globalForStrategies.__VEPR_AUTH_STRATEGY_REGISTRY__ = authStrategyRegistry;

export function getAuthStrategyRegistry(): AuthStrategyRegistry {
  return authStrategyRegistry;
}

export function registerAuthStrategy(
  strategy: AuthStrategy,
  options?: { enabled?: boolean },
): void;
export function registerAuthStrategy(
  id: AuthStrategyId,
  strategy: AuthStrategy,
  options?: { enabled?: boolean },
): void;
export function registerAuthStrategy(
  idOrStrategy: AuthStrategyId | AuthStrategy,
  maybeStrategyOrOptions?: AuthStrategy | { enabled?: boolean },
  options?: { enabled?: boolean },
): void {
  if (typeof idOrStrategy === "string") {
    authStrategyRegistry.register(
      idOrStrategy,
      maybeStrategyOrOptions as AuthStrategy,
      options,
    );
  } else {
    authStrategyRegistry.register(
      idOrStrategy,
      maybeStrategyOrOptions as { enabled?: boolean } | undefined,
    );
  }
}

export function unregisterAuthStrategy(id: string): boolean {
  return authStrategyRegistry.unregister(id);
}

export async function clearAuthStrategies(): Promise<void> {
  await authStrategyRegistry.disposeAll();
  authStrategyRegistry.clear();
}
