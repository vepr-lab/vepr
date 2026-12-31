import { ApplicationBuilder } from "@vepr/core";
import {
  type RedisQueueServiceOptions,
  RedisQueueServiceProvider,
} from "./providers/redis-queue.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    withRedisQueue(options: RedisQueueServiceOptions): this;
  }
}

ApplicationBuilder.prototype.withRedisQueue = function (
  this: ApplicationBuilder,
  options: RedisQueueServiceOptions,
): ApplicationBuilder {
  return this.use((c) => new RedisQueueServiceProvider(c, options));
};
