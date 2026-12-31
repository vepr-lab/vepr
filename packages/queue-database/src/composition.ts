import { ApplicationBuilder } from "@vepr/core";
import {
  type DatabaseQueueServiceOptions,
  DatabaseQueueServiceProvider,
} from "./providers/database-queue.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    withDatabaseQueue(options?: DatabaseQueueServiceOptions): this;
  }
}

ApplicationBuilder.prototype.withDatabaseQueue = function (
  this: ApplicationBuilder,
  options?: DatabaseQueueServiceOptions,
): ApplicationBuilder {
  return this.use((c) => new DatabaseQueueServiceProvider(c, options));
};
