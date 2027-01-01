import { ApplicationBuilder } from "@vepr/core";
import { StorageServiceProvider } from "./providers/storage.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    withStorage(): this;
  }
}

ApplicationBuilder.prototype.withStorage = function (
  this: ApplicationBuilder,
): ApplicationBuilder {
  return this.use(StorageServiceProvider);
};
