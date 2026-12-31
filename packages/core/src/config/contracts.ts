import type { Token } from "../ioc/tokens.js";

export interface IConfigService {
  get<T = any>(key: string, defaultValue?: T): T;
  getAll(): Record<string, any>;
  has(key: string): boolean;
  set(key: string, value: any): void;
}

export interface VeprConfig {
  debug?: boolean;
  [key: string]: any;
}

export const DEFAULT_CONFIG: VeprConfig = {};

export interface IVeprConfigProvider {
  get(): Promise<VeprConfig>;
}

export const CONFIG_SERVICE: Token<IConfigService> =
  Symbol.for("vepr:kernel:config");

export const VEPR_CONFIG: Token<IVeprConfigProvider> = Symbol.for(
  "vepr:kernel:vepr-config",
);
