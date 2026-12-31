import { COOKIE_STORE, REQUEST_CONTEXT } from "../../http/contracts.js";
import { ServiceProvider } from "../../ioc/service-provider.js";
import { HonoCookieStore, HonoRequestContext } from "./hono-http.js";

/**
 * Service provider that binds Hono runtime adapters for cookies and request context.
 *
 * Applications built with Hono can register this provider alongside
 * `veprHonoMiddleware()` to enable request-scoped cookies, headers, and redirects.
 */
export class HonoTransportServiceProvider extends ServiceProvider {
  register(): void {
    if (typeof process !== "undefined" && process.env.VEPR_CLI === "1") {
      return;
    }

    this.container.register({
      token: COOKIE_STORE,
      useClass: HonoCookieStore,
      singleton: true,
    });

    this.container.register({
      token: REQUEST_CONTEXT,
      useClass: HonoRequestContext,
      singleton: true,
    });
  }
}
