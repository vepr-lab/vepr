import { CACHE_PROVIDER, type Container, ServiceProvider } from "@vepr/core";
import {
  type IRedisCacheClient,
  type RedisCacheOptions,
  RedisCacheProvider,
} from "../redis-cache.js";

export interface RedisCacheServiceOptions extends RedisCacheOptions {
  client: IRedisCacheClient;
}

export class RedisCacheServiceProvider extends ServiceProvider {
  constructor(
    container: Container,
    private readonly options: RedisCacheServiceOptions,
  ) {
    super(container);
  }

  override register(): void {
    const { client, prefix } = this.options;
    this.container.register({
      token: CACHE_PROVIDER,
      useValue: new RedisCacheProvider(client, { prefix }),
      singleton: true,
    });
  }
}
