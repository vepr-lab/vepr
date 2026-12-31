# Project structure and configuration

Vepr does not force a rigid directory layout, but scaffolded applications follow a predictable convention so the `vepr` CLI and migrations work together with zero boilerplate.

## Typical directory layout

A full-stack Next.js and Vepr application (`basic-next`) is organized as follows:

```text
my-app/
├── app/
│   ├── (site)/                  # Application-owned public routes and layouts
│   ├── globals.css              # Tailwind CSS v4 + @vepr/ui/globals.css
│   └── layout.tsx               # Root HTML shell, ThemeProvider, I18nProvider
├── components/                  # Application React components and layouts
├── lib/
│   └── vepr.ts                  # Application composition root and bootstrap()
├── locales/
│   ├── en.json                  # English ICU translation dictionary
│   └── de.json                  # German ICU translation dictionary
├── migrations/
│   └── index.ts                 # Application-level database migrations
├── instrumentation.ts           # Next.js server startup hook
├── next.config.ts               # Next.js configuration
├── vepr.config.ts               # Vepr framework configuration
└── package.json
```

## Framework configuration (`vepr.config.ts`)

Place a `vepr.config.ts` file at the root of your project to configure framework-wide defaults such as the private admin path prefix and supported locales:

```ts
// vepr.config.ts
import type { VeprConfig } from "@vepr/core";

const config: VeprConfig = {
  privatePath: "/app",
  intl: {
    cookie: "VEPR_LOCALE",
    default: "en",
    locales: ["en", "de"],
    timeZone: "UTC",
  },
  debug: false,
};

export default config;
```

### Configuration properties

`VeprConfig` supports the following settings:

| Property        | Type       | Default         | Description                                                         |
| --------------- | ---------- | --------------- | ------------------------------------------------------------------- |
| `privatePath`   | `string`   | `"/app"`        | URL prefix used for protected admin routes.                         |
| `intl.cookie`   | `string`   | `"NEXT_LOCALE"` | Cookie name used by `@vepr/intl` to persist the active user locale. |
| `intl.default`  | `string`   | `"en"`          | Fallback locale when no cookie or `Accept-Language` match is found. |
| `intl.locales`  | `string[]` | `["en"]`        | List of locale codes supported by the application.                  |
| `intl.timeZone` | `string`   | `"UTC"`         | Default IANA time zone for date and time formatting.                |
| `debug`         | `boolean`  | `false`         | Enables verbose diagnostic logging across kernel services.          |

## Environment variables (`.env`)

Runtime secrets and infrastructure connection strings belong in `.env` (or your deployment platform's environment settings) and are read through `ConfigService`:

```ini
# Database connection (better-sqlite3, pg, or mysql2)
DB_CLIENT=better-sqlite3
DATABASE_URL=./data/app.sqlite

# Application URL
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Mail transport (console, smtp, or custom)
MAIL_TRANSPORT=console
MAIL_FROM_ADDRESS=noreply@example.com

# Local file storage directory
FILE_STORAGE_FOLDER=public/uploads
```

## Next steps

Now that you know how a Vepr project is structured, explore the `@vepr/core` fundamentals:

- [IoC container and service providers](../fundamentals/ioc-and-providers.md) - Learn how tokens, constructor injection, `ServiceProvider` classes, and `Application` work under the hood.
