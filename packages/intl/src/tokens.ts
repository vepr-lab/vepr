import type { Token } from "@vepr/core";
import type { IntlService } from "./intl.service.js";

export const INTL_MESSAGE_LOADERS = Symbol.for("vepr:intl:message_loaders");
export const INTL_SERVICE: Token<IntlService> = Symbol.for("vepr:intl:service");

export interface ILocaleResolver {
  getLocale(): Promise<string> | string;
}

export const LOCALE_RESOLVER: Token<ILocaleResolver> = Symbol.for(
  "vepr:intl:locale-resolver",
);
