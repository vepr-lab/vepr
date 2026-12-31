import type { Token } from "@vepr/core";
import type { AuthRoutesConfig } from "./entities.js";

/**
 * IoC Token for application authentication routes configuration.
 */
export const AUTH_ROUTES: Token<AuthRoutesConfig> =
  Symbol.for("vepr:auth:routes");

/**
 * IoC Token for application router service (used for route rewrites).
 */
export const ROUTER_SERVICE: Token<any> = Symbol.for("vepr:router:service");
