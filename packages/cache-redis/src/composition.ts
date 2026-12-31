import { ApplicationBuilder } from "@vepr/core";
import {
  type RedisCacheServiceOptions,
  RedisCacheServiceProvider,
} from "./providers/redis-cache.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    withRedisCache(options: RedisCacheServiceOptions): this;
  }
}

ApplicationBuilder.prototype.withRedisCache = function (
  this: ApplicationBuilder,
  options: RedisCacheServiceOptions,
): ApplicationBuilder {
  return this.use((c) => new RedisCacheServiceProvider(c, options));
};
