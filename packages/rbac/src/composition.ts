import { ApplicationBuilder, type Container } from "@vepr/core";
import type { RbacConfig } from "./contracts.js";
import { RbacServiceProvider } from "./providers/rbac.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    /**
     * Registers the {@link RbacServiceProvider} with the application.
     */
    withRbac(config?: RbacConfig): this;
  }
}

ApplicationBuilder.prototype.withRbac = function (
  this: ApplicationBuilder,
  config?: RbacConfig,
): ApplicationBuilder {
  return this.use((c: Container) => new RbacServiceProvider(c, config));
};
