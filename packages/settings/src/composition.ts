import { ApplicationBuilder } from "@vepr/core";
import {
  type SettingsConfig,
  SettingsServiceProvider,
} from "./providers/settings.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    /**
     * Registers the SettingsServiceProvider into the application.
     */
    withSettings(config?: SettingsConfig): this;
  }

  interface VeprConfig {
    /**
     * Configuration options for @vepr/settings.
     */
    settings?: SettingsConfig;
  }
}

ApplicationBuilder.prototype.withSettings = function (
  this: ApplicationBuilder,
  config?: SettingsConfig,
): ApplicationBuilder {
  return this.use((c) => new SettingsServiceProvider(c, config));
};
