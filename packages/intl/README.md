# `@vepr/intl`

Internationalization, ICU message formatting, locale detection, and framework adapters for Vepr.

## Overview

`@vepr/intl` provides server-side and client-side internationalization for Vepr applications. It combines `intl-messageformat` for ICU message formatting, `negotiator` and `@formatjs/intl-localematcher` for HTTP `Accept-Language` negotiation, a priority-ordered dictionary loader (`IntlService`), and adapters for React (Server and Client Components).

### Key features

- **Priority-layered message loading**: Merges built-in core locales (`en`, `pl`), filesystem JSON dictionaries (`locales/<locale>.json`), pluggable message loaders sorted by priority, and manually registered overrides.
- **Locale detection**: Resolves the active locale from the configured cookie first, then negotiates `Accept-Language` headers against supported locales, falling back to the default locale.
- **ICU message formatting and date/time helpers**: `createTranslator()` provides `t`, `text`, `date`, and `relativeTime` formatters using `IntlMessageFormat`, `Intl.DateTimeFormat`, and `Intl.RelativeTimeFormat`.
- **Strong TypeScript key inference**: Augment `IntlMessages` via module declaration to get autocomplete for nested dot-separated translation keys (`TranslationKeys`).
- **React adapters**: Dedicated subpath exports for React (`./react`, `./react/server`).

## Installation and peer dependencies

Install `@vepr/intl` with `@vepr/core`:

```bash
bun add @vepr/intl @vepr/core
```

### Dependencies and optional peers

| Package | Relationship | Purpose |
| --- | --- | --- |
| `@vepr/core` | Dependency (`1.0.0`) | IoC container, `ServiceProvider`, `COOKIE_STORE`, `REQUEST_CONTEXT`, `VEPR_CONFIG` |
| `intl-messageformat` | Dependency (`^11.2.12`) | ICU message formatting |
| `@formatjs/intl-localematcher` | Dependency (`^0.8.13`) | Best-fit locale matching |
| `negotiator` | Dependency (`^1.0.0`) | HTTP `Accept-Language` header parsing |
| `react`, `react-dom` | Optional peers (`^19`) | React Client and Server Component adapters |
| `next` | Optional peer (`^16`) | Next.js Server Component integration |

## Package exports

| Subpath | Source | Contents |
| --- | --- | --- |
| `@vepr/intl` | `src/index.ts` | Core and server API: `IntlServiceProvider`, `IntlService`, `getTranslation`, config helpers, detection, loader helpers, port tokens, `createTranslator`, and domain constants/types/utils |
| `@vepr/intl/react` | `src/adapters/react/index.ts` | React client adapter (`I18nProvider`, `useLocale`, `useSupportedLocales`, `useTimeZone`, `useTranslation`, `useTranslations`) |
| `@vepr/intl/react/server` | `src/adapters/react/server.tsx` | React Server Component `I18nProvider` and `getTranslation` |

## Architecture

| Layer | Directory | Responsibility |
| --- | --- | --- |
| **Core** | `src/` | `DEFAULT_INTL_CONFIG`, `IN_MS`, `deepMerge()`, TypeScript contracts (`types.ts`), config resolution (`config.ts`), locale detection (`detection.ts`), `IntlService` (`intl.service.ts`), loader helpers (`loader.ts`), translator/date/relativeTime formatters (`translator.ts`), and IoC tokens (`tokens.ts`) |
| **Locales** | `src/locales/` | Built-in core locale dictionaries (`en`, `pl`) |
| **Adapters** | `src/adapters/` | React integration (client and server components) |
| **Providers** | `src/providers/` | `IntlServiceProvider` for IoC registration |

## Configuration and provider registration

### `vepr.config.ts` and environment variables

`@vepr/intl` augments `@vepr/core`'s `VeprConfig` with `intl?: Partial<IntlConfig>`. `getIntlConfig()` (server-only) resolves values in the following precedence order:

1. Environment variables:
   - `cookie`: `VEPRCONFIG_INTL_COOKIE` or `NEXT_PUBLIC_INTL_COOKIE`
   - `default`: `VEPRCONFIG_INTL_DEFAULT` or `NEXT_PUBLIC_INTL_DEFAULT`
   - `locales`: `VEPRCONFIG_INTL_LOCALES` or `NEXT_PUBLIC_INTL_LOCALES` (comma-separated)
   - `timeZone`: `VEPRCONFIG_INTL_TIMEZONE`, `NEXT_PUBLIC_INTL_TIMEZONE`, `NEXT_PUBLIC_TIMEZONE`, or `TZ`
2. `vepr.config.ts` (`config.intl`)
3. `DEFAULT_INTL_CONFIG`: `{ cookie: "VEPR_LOCALE", default: "en", locales: ["en"], timeZone: "UTC" }`

### Registering `IntlServiceProvider`

```ts
import { Container } from "@vepr/core";
import { IntlServiceProvider } from "@vepr/intl";

const container = new Container();
const intlProvider = new IntlServiceProvider(container, {
  loaders: [
    {
      id: "app",
      priority: 200,
      load: async (locale) => {
        const mod = await import(`./locales/${locale}.json`);
        return mod.default;
      },
    },
  ],
});

intlProvider.register();
await intlProvider.boot();
```

### Message loading priority in `IntlService`

When `getMessages(locale, searchDirectories?)` runs, dictionaries are deep-merged in ascending priority order (later layers override earlier keys):

1. **Core locales (priority `0`)**: Built-in `en` and `pl` dictionaries.
2. **Filesystem JSON (priority `50`)**: `<dir>/<locale>.json` in any `searchDirectories` plus `path.join(process.cwd(), "locales")`.
3. **Registered loaders (default priority `100`)**: Sorted ascending by `priority` (for example, plugins at `100`, app loaders at `200+`).
4. **Manually registered messages (highest priority)**: Dictionaries added via `registerMessages(locale, messages)`.

## API reference

### Domain constants, types, and utilities

- **Constants**: `DEFAULT_INTL_CONFIG`, `COOKIE_NAME` (`"VEPR_LOCALE"`), `DEFAULT_LOCALE` (`"en"`), `LOCALES` (`["en"]`), `IN_MS` (`SECOND`, `MINUTE`, `HOUR`, `DAY`, `WEEK`, `MONTH`, `YEAR`).
- **Types**: `CoercibleDate`, `IntlMessageFormat`, `AbstractIntlMessages`, `LocaleMessages`, `IntlConfig`, `IntlMessages`, `MessageLoaderFn`, `MessageLoaderRecord`, `NestedKeyOf<T>`, `TranslationKeys<N>`, `DateFormat`, `TimeFormat`.
- **Utils**: `deepMerge(target, source)` - recursively merges plain objects while replacing arrays and primitives.

### Application services, config, and detection

- **Config (`@vepr/intl`)**: `getIntlConfig()`, `getSupportedLocales()`, `getDefaultLocale()`, `getDefaultTimeZone()`.
- **Detection (`@vepr/intl`)**:
  - `detectLocale(supportedLocales, defaultLocale)` - negotiates the `accept-language` header via `REQUEST_CONTEXT`.
  - `getCurrentLocale()` - checks the configured locale cookie via `COOKIE_STORE` against `locales`, falling back to `detectLocale()`.
- **Service and loaders (`@vepr/intl`)**:
  - `IntlService`: `registerLoader(loader, priority?)`, `registerMessages(locale, messages)`, `getMessages(locale, searchDirectories?)`.
  - Helpers: `registerMessages(locale, messages)`, `registerMessageLoader(loader, priority?)`, `getMessages(locale, searchDirectories?)`.
- **IoC tokens**: `INTL_MESSAGE_LOADERS`, `INTL_SERVICE`, `LOCALE_RESOLVER` (`ILocaleResolver`).

### Translator and formatters

- `createTranslator({ messages, locale, timeZone })` - returns `{ t, text, date, relativeTime, locale, timeZone }`.
- `getNestedMessage(messages, path)` - resolves nested dot-separated paths, supporting keys that themselves contain dots.
- `formatMessage(message, values?, locale?)` - formats ICU messages using `IntlMessageFormat`.
- `i18n(key: string): string` - identity marker function for static key extraction tools.
- `coerceDate(date: CoercibleDate): Date` - converts `Date | string | number` to `Date` or throws an `Error`.
- `createTextFormatter({ messages, locale })` - returns `(key, values?) => string` (falls back to formatting `key` if not found).
- `createDateFormatter({ locale, timeZone })` - returns `(date, options?) => string` using `Intl.DateTimeFormat`.
- `createRelativeTimeFormatter({ locale, timeZone })` - returns `(rawDate, { now?, numeric?, style?, timeZone? }?) => string` using `Intl.RelativeTimeFormat`.

### Framework adapters

- **React Client (`@vepr/intl/react`)**:
  - `I18nProvider({ children, locale, locales?, messages, timeZone? })`
  - `useLocale(): string`
  - `useSupportedLocales(): string[]`
  - `useTimeZone(): string | undefined`
  - `useTranslation()` and `useTranslations()` - return `createTranslator(...)`.
- **React Server (`@vepr/intl/react/server`)**:
  - `I18nProvider({ children })` - async Server Component that resolves `getIntlConfig()`, `getCurrentLocale()`, and `getMessages(locale)` and wraps the client `I18nProvider`.
  - `getTranslation(localeOverride?, timeZoneOverride?)` - async helper returning `createTranslator(...)`.

## Practical usage examples

### React Server and Client Components

```tsx
// app/layout.tsx (Server Component)
import { I18nProvider } from "@vepr/intl/react/server";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}
```

```tsx
// components/Greeting.tsx (Client Component)
"use client";
import { useTranslation } from "@vepr/intl/react";

export function Greeting({ name, updatedAt }: { name: string; updatedAt: Date }) {
  const { t, relativeTime } = useTranslation();

  return (
    <div>
      <p>{t("greeting", { name })}</p>
      <span>{relativeTime(updatedAt)}</span>
    </div>
  );
}
```

### Type-safe message keys

```ts
// types/intl.d.ts
declare module "@vepr/intl" {
  interface IntlMessages {
    common: {
      save: string;
      cancel: string;
    };
  }
}
```

### Standalone translator in Node.js

```ts
import { createTranslator } from "@vepr/intl";

const { t, date } = createTranslator({
  locale: "en",
  timeZone: "UTC",
  messages: {
    welcome: "Hello, {name}!",
  },
});

console.log(t("welcome", { name: "Ada" })); // "Hello, Ada!"
console.log(date(new Date("2026-01-15T00:00:00Z"))); // "Jan 15, 2026"
```
