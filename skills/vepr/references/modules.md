# Application Modules

# Vepr Intl Guide (`@vepr/intl`)

`@vepr/intl` provides ICU message formatting (`intl-messageformat`), locale negotiation (`negotiator`, `@formatjs/intl-localematcher`), server translation helpers, and React bindings.

## 1. Composition Root Setup

Register `IntlServiceProvider` with your locale loaders in `lib/vepr.ts`:

```ts
import { Application } from "@vepr/core";
import { IntlServiceProvider } from "@vepr/intl";
import enMessages from "../locales/en.json";
import plMessages from "../locales/pl.json";

export const app = Application.configure()
  .use(
    (c) =>
      new IntlServiceProvider(c, {
        loaders: [
          {
            id: "app-locales",
            priority: 200,
            load: async (locale: string) =>
              locale === "en" ? enMessages : plMessages,
          },
        ],
      }),
  )
  .create();
```

Config helpers: `getIntlConfig()`, `getSupportedLocales()`, `getDefaultLocale()`, `getDefaultTimeZone()`.

## 2. Server & Client Usage

### Server (`@vepr/intl`)

```ts
import { getTranslation } from "@vepr/intl";

const t = await getTranslation("en");
const heading = t("dashboard.welcome", { name: "Alice" });
```

### React Client (`@vepr/intl/react`)

Wrap your component tree with `<I18nProvider>` and use hooks in client components:

```tsx
"use client";

import {
  I18nProvider,
  useLocale,
  useSupportedLocales,
  useTimeZone,
  useTranslations,
} from "@vepr/intl/react";

export function Greeting() {
  const t = useTranslations();
  const locale = useLocale();
  return <p>{t("greeting", { locale })}</p>;
}
```

Subpaths: `@vepr/intl/react`, `@vepr/intl/react/server`.

---

# Vepr Mail Guide (`@vepr/mail`)

`@vepr/mail` provides a transport-agnostic mailer port (`MAILER` / `IMailer`) and `sendMail` helper with `"smtp"` (Nodemailer, default), `"console"`, and `"custom"` drivers, plus Resend adapter (`ResendMailService`).

## 1. Composition Root Setup

Import `@vepr/mail` in `lib/vepr.ts` and call `.withMail()` (or `.withCommunication()`):

```ts
import "@vepr/mail";
import { Application } from "@vepr/core";

export const app = Application.configure()
  .withMail()
  .create();
```

`MailConfig` in `vepr.config.ts` supports: `transport` (`"smtp" | "console" | "custom"`), `service`, `host`, `port`, `secure`, `ignoreTLS`, `username`, `password`, `from`, `fromName`.

## 2. Sending Messages

`MailMessage` supports `to`, `cc`, `bcc`, `replyTo`, `from`, `subject`, `text`, `html`, `attachments`, `priority`, and `headers`:

```ts
import { sendMail } from "@vepr/mail";

await sendMail({
  to: { name: "Alice", address: "alice@example.com" },
  subject: "Verify your email",
  text: "Your verification code is 123456.",
  html: "<p>Your verification code is <strong>123456</strong>.</p>",
  attachments: [{ filename: "welcome.txt", content: "Welcome to Vepr!" }],
});
```

You can also resolve `MAILER` directly from the container via `await app(MAILER)`.

---

# Vepr Settings Guide (`@vepr/settings`)

`@vepr/settings` stores application key-value settings in SQL via `@vepr/orm` and caches lookups automatically through `@vepr/core` cache (`CACHE_PROVIDER`).

## 1. Composition Root Setup

Import `@vepr/settings` in `lib/vepr.ts` after `DatabaseServiceProvider` and call `.withSettings(...)`:

```ts
import "@vepr/settings";
import { Application } from "@vepr/core";
import { DatabaseServiceProvider } from "@vepr/orm";

export const app = Application.configure()
  .use(DatabaseServiceProvider)
  .withSettings({ autoMigrate: true })
  .create();
```

Subpaths: `@vepr/settings/models`, `@vepr/settings/migrations`.

## 2. Reading & Writing Settings

Resolve `SettingsService` from the container (`get`, `set`, `has`, `delete`, `all`):

```ts
import { app } from "@vepr/core";
import { SettingsService } from "@vepr/settings";

const settings = await app(SettingsService);
await settings.set("site.name", "Vepr App");
const exists = await settings.has("site.name");
const allSettings = await settings.all();
```

---

# Vepr Storage Guide (`@vepr/storage`)

`@vepr/storage` provides a unified file storage port (`STORAGE_SERVICE`, `IStorageService`, `IStorageProvider`, `StorageService`) with local disk (`LocalFileProvider`) and S3-compatible (`S3StorageProvider`, `S3StorageConfig`) adapters.

## 1. Composition Root Setup

Register `StorageServiceProvider` in `lib/vepr.ts`, and register concrete drivers (`LocalFileProvider` or `S3StorageProvider`) on `STORAGE_SERVICE`:

```ts
import { Application } from "@vepr/core";
import {
  LocalFileProvider,
  S3StorageProvider,
  STORAGE_SERVICE,
  StorageServiceProvider,
} from "@vepr/storage";

export const app = Application.configure()
  .use(StorageServiceProvider)
  .create();
```

Subpath: `@vepr/storage/contracts`.

## 2. Uploading & Managing Files

Resolve `STORAGE_SERVICE` (`IStorageService`) from the container (`upload`, `delete`, `registerProvider`, `unregisterProvider`, `setDefaultProvider`, `getDefaultProviderId`, `getProviders`):

```ts
import { app } from "@vepr/core";
import { STORAGE_SERVICE } from "@vepr/storage";

const storage = await app(STORAGE_SERVICE);
const uploaded = await storage.upload(file); // returns StorageData | StorageError
if (!("error" in uploaded)) {
  await storage.delete(uploaded.serviceId);
}
```
