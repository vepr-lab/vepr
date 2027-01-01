import { ApplicationBuilder } from "@vepr/core";
import {
  type IntlProviderOptions,
  IntlServiceProvider,
} from "./providers/intl.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    withIntl(options?: IntlProviderOptions): this;
  }
}

ApplicationBuilder.prototype.withIntl = function (
  this: ApplicationBuilder,
  options?: IntlProviderOptions,
): ApplicationBuilder {
  return this.use((c) => new IntlServiceProvider(c, options));
};
