import { type Container, ServiceProvider } from "@vepr/core";
import { getCurrentLocale } from "../detection.js";
import { IntlService } from "../intl.service.js";
import {
  INTL_MESSAGE_LOADERS,
  INTL_SERVICE,
  LOCALE_RESOLVER,
} from "../tokens.js";
import type { MessageLoaderFn, MessageLoaderRecord } from "../types.js";

export interface IntlProviderOptions {
  loaders?: (MessageLoaderRecord | MessageLoaderFn)[];
}

export class IntlServiceProvider extends ServiceProvider {
  constructor(
    container: Container,
    private readonly options: IntlProviderOptions = {},
  ) {
    super(container);
  }

  register(): void {
    this.container.register({
      token: INTL_MESSAGE_LOADERS,
      useValue: this.options.loaders || [],
    });

    this.container.register({
      token: IntlService,
      useClass: IntlService,
      inject: [INTL_MESSAGE_LOADERS],
      singleton: true,
    });

    this.container.register({
      token: INTL_SERVICE,
      useFactory: (service: IntlService) => service,
      inject: [IntlService],
      singleton: true,
    });

    this.container.register({
      token: LOCALE_RESOLVER,
      useValue: {
        getLocale: () => getCurrentLocale(),
      },
      singleton: true,
    });
  }

  async boot(): Promise<void> {
    (globalThis as any).__VEPR_ASYNC_LOCALE_RESOLVER__ = getCurrentLocale;
  }
}
