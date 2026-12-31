import { getVeprConfig } from "./config.loader.js";
import type { IVeprConfigProvider, VeprConfig } from "./contracts.js";

/**
 * `IVeprConfigProvider` adapter backed by the jiti-based `vepr.config.ts` loader.
 */
export class VeprConfigProvider implements IVeprConfigProvider {
  get(): Promise<VeprConfig> {
    return getVeprConfig();
  }
}
