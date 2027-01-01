import { ApplicationBuilder, type Container } from "@vepr/core";
import type { MfaConfig } from "./mfa.service.js";
import { MfaServiceProvider } from "./providers/mfa.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    withMfa(config?: MfaConfig): this;
  }
}

ApplicationBuilder.prototype.withMfa = function (
  this: ApplicationBuilder,
  config?: MfaConfig,
): ApplicationBuilder {
  return this.use((c: Container) => new MfaServiceProvider(c, config));
};
