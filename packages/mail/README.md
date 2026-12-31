# @vepr/mail

Transport-agnostic email delivery for Vepr applications, with built-in SMTP (Nodemailer), Resend REST API, console, and custom transport support.

## Overview

`@vepr/mail` separates message composition from delivery. Application services build transport-agnostic `MailMessage` objects and pass them to the `IMailer` port or the `sendMail()` helper, while `MailServiceProvider` selects and binds the active transport at boot time.

### Key features

- **Port-and-adapter architecture**: Program against `IMailer` and `MailMessage` without coupling application code to a specific email vendor.
- **Built-in transports**:
  - **SMTP (`NodemailerMailService`)**: Powered by Nodemailer with support for custom SMTP hosts, well-known services, TLS options, and authentication.
  - **Resend (`ResendMailService`)**: Uses native `fetch` against the Resend REST API with zero additional SDK dependencies.
  - **Console (`ConsoleMailService`)**: Logs outgoing messages to the console for local development and testing.
  - **Custom (`CUSTOM_MAILER`)**: Bind any `IMailer` implementation (for example Amazon SES, Postmark, or an outbox table) without modifying framework code.
- **Automatic development fallback**: Defaults to `ConsoleMailService` when `MAIL_TRANSPORT` is unset and no SMTP host, service, or credentials are configured.
- **Kernel integration**: Registers `ApplicationBuilder.prototype.withMail()` and `ApplicationBuilder.prototype.withCommunication()`.

## Installation

```bash
bun add @vepr/mail @vepr/core
```

`nodemailer` is included as a direct dependency of `@vepr/mail`. There are no optional peer dependencies.

## Package exports

`@vepr/mail` exposes a single main entry point:

| Export subpath | Description |
| --- | --- |
| `@vepr/mail` | Main entry point exporting mail message types, application context and `sendMail`, `IMailer` and tokens, `MailConfig` and `ApplicationBuilder` extensions, `MailServiceProvider`, and all transport drivers. |
| `@vepr/mail/package.json` | Package manifest metadata. |

## Architecture and available transports

The package is organized into four layers:

- **Domain (`MailMessage`, `MailAddress`, `MailAttachment`, `MailRecipient`)**: Transport-neutral DTOs representing recipients, bodies, headers, priorities, and attachments.
- **Application (`IMailer`, `sendMail`, `mailContext`, `bindMailContext`)**: The `IMailer` port, dependency injection tokens (`MAILER`, `MAIL_SERVICE`, `CUSTOM_MAILER`), and a global context boundary bound once at boot.
- **Drivers (`NodemailerMailService`, `ResendMailService`, `ConsoleMailService`)**: Concrete `IMailer` transport drivers.
- **Providers (`MailServiceProvider`)**: Reads configuration via `ConfigService` or `process.env`, selects the transport in `boot()`, rebinds `MAILER`, and calls `bindMailContext()`.

### Transport selection rules

`MailServiceProvider.boot()` inspects `MAIL_TRANSPORT` (case-insensitive, trimmed) from `ConfigService` or `process.env`:

| `MAIL_TRANSPORT` value | Selected transport | Notes |
| --- | --- | --- |
| `"custom"` | `CUSTOM_MAILER` from container | Throws an `Error` if no provider is registered under `CUSTOM_MAILER`. |
| `"console"` | `ConsoleMailService` | Logs message summaries with `console.log("vepr:mail", ...)`. |
| `"resend"` | `ResendMailService` | Requires `RESEND_API_KEY` and either `message.from` or `MAIL_FROM_ADDRESS`. |
| `"smtp"` | `NodemailerMailService` | Resolves the `MAILER` factory registered in `register()`. |
| Unset | `NodemailerMailService` or `ConsoleMailService` | Uses `NodemailerMailService` if `MAIL_HOST`, `MAIL_SERVICE`, or SMTP username/password pairs are set; otherwise logs a warning and falls back to `ConsoleMailService`. |

## Configuration and ServiceProvider registration

### Using `ApplicationBuilder`

Import `@vepr/mail` (which applies the `ApplicationBuilder` and `VeprConfig` module augmentations) and call `.withMail()` or its alias `.withCommunication()`:

```ts
import { Application } from "@vepr/core";
import "@vepr/mail";

const app = Application.configure().withMail().create();
await app.bootstrap();
```

### Registering `MailServiceProvider` directly

```ts
import { Container } from "@vepr/core";
import { MailServiceProvider } from "@vepr/mail";

const container = new Container();
const provider = new MailServiceProvider(container);
provider.register();
await provider.boot();
```

### Environment variables

`MailServiceProvider` reads the following keys from `ConfigService` first and falls back to `process.env`:

| Variable | Transport | Description |
| --- | --- | --- |
| `MAIL_TRANSPORT` | All | `"smtp"`, `"resend"`, `"console"`, or `"custom"`. |
| `MAIL_SERVICE` | `smtp` | Nodemailer well-known service name (for example `"gmail"` or `"sendgrid"`). |
| `MAIL_HOST` | `smtp` | SMTP server hostname (defaults to `"localhost"` when neither `MAIL_HOST` nor `MAIL_SERVICE` is set). |
| `MAIL_PORT` | `smtp` | SMTP port (defaults to `587` when `MAIL_HOST` is set). |
| `MAIL_SECURE` | `smtp` | `"true"` or `"1"` to force TLS/SSL (defaults to `true` when port is `465`, `false` otherwise). |
| `MAIL_IGNORE_TLS` | `smtp` | `"true"` or `"1"` to ignore TLS certificate validation errors. |
| `MAIL_USERNAME` | `smtp` | SMTP authentication username. |
| `MAIL_PASSWORD` | `smtp` | SMTP authentication password. |
| `GOOGLE_SMTP_APP_USERNAME` | `smtp` | Takes precedence over `MAIL_USERNAME` when set. |
| `GOOGLE_SMTP_APP_PASSWORD` | `smtp` | Takes precedence over `MAIL_PASSWORD` when set. |
| `MAIL_FROM_ADDRESS` | `smtp`, `resend` | Default sender email address. |
| `MAIL_FROM_NAME` | `smtp`, `resend` | Default sender display name. |
| `RESEND_API_KEY` | `resend` | API key for the Resend REST API. |

### `VeprConfig` augmentation

`@vepr/mail` augments `@vepr/core`'s `VeprConfig` interface with an optional `mail?: MailConfig` property:

```ts
export interface MailConfig {
  transport?: "smtp" | "console" | "custom" | string;
  service?: string;
  host?: string;
  port?: number | string;
  secure?: boolean;
  ignoreTLS?: boolean;
  username?: string;
  password?: string;
  from?: string;
  fromName?: string;
}
```

<!-- prettier-ignore -->
> [!NOTE]
> `MailServiceProvider` reads `MAIL_*`, `GOOGLE_SMTP_APP_*`, and `RESEND_API_KEY` keys from `ConfigService` or `process.env`. Make sure your configuration loader populates those keys or sets the corresponding environment variables.

## API reference

### Domain types

#### `MailAddress`

```ts
export interface MailAddress {
  name?: string;
  address: string;
}
```

#### `MailRecipient`

```ts
export type MailRecipient = string | MailAddress;
```

#### `MailAttachment`

```ts
export interface MailAttachment {
  filename?: string;
  /** Inline content (string or Buffer). Mutually exclusive with `path`. */
  content?: string | Buffer;
  /** File path to read the attachment from. Mutually exclusive with `content`. */
  path?: string;
  contentType?: string;
  /** Content-ID for inline images referenced from HTML (`cid:`). */
  cid?: string;
  encoding?: string;
}
```

#### `MailMessage` (also exported as `SendMailOptions`)

```ts
export interface MailMessage {
  to: MailRecipient | MailRecipient[];
  subject: string;
  text?: string;
  html?: string;
  from?: MailRecipient;
  cc?: MailRecipient | MailRecipient[];
  bcc?: MailRecipient | MailRecipient[];
  replyTo?: MailRecipient;
  attachments?: MailAttachment[];
  priority?: "high" | "normal" | "low";
  headers?: Record<string, string>;
}
```

### Application ports, tokens, and functions

#### `IMailer`

```ts
export interface IMailer {
  sendMail(message: MailMessage): Promise<void>;
}
```

#### Injection tokens

- `MAILER: Token<IMailer>` - `Symbol.for("vepr:communication:mailer")`
- `MAIL_SERVICE: Token<IMailer>` - Backward-compatibility alias for `MAILER`.
- `CUSTOM_MAILER: Token<IMailer>` - `Symbol.for("vepr:communication:custom-mailer")`

#### `sendMail(message: MailMessage): Promise<void>`

Sends a `MailMessage` through the `IMailer` bound in `MailContext`.

#### `bindMailContext(context: MailContext): void`

Binds `{ mailer: IMailer }` to the global mail context. Called automatically by `MailServiceProvider.boot()`, or manually in tests.

#### `mailContext(): MailContext`

Returns the bound `MailContext`. Throws `AppError.Internal` if `MailServiceProvider` has not booted and `bindMailContext()` has not been called.

### Transport drivers

#### `NodemailerMailService` (also exported as `MailService`)

```ts
export interface NodemailerMailConfig {
  getService?: () => string | undefined;
  getHost?: () => string | undefined;
  getPort?: () => number | string | undefined;
  getSecure?: () => boolean | undefined;
  getIgnoreTLS?: () => boolean | undefined;
  getUsername?: () => string | undefined;
  getPassword?: () => string | undefined;
  getFromAddress?: () => string | undefined;
  getFromName?: () => string | undefined;
}
```

- `new NodemailerMailService(config: NodemailerMailConfig)`
- `defaultFrom: MailRecipient` - Getter returning the resolved default sender address. If `getFromAddress()` is omitted, it falls back to `getUsername()` (formatted with `getFromName()` or `"Vepr <username>"`), and finally `"Vepr"`.
- `toSendMailOptions(message: MailMessage): SendMailOptions` - Converts a `MailMessage` into Nodemailer `SendMailOptions`, applying `defaultFrom` when `message.from` is omitted.
- `sendMail(message: MailMessage): Promise<void>` - Sends the message via the underlying Nodemailer `Transporter`.

#### `ResendMailService`

```ts
export interface ResendMailConfig {
  getApiKey: () => string | undefined;
  getFromAddress?: () => string | undefined;
  getFromName?: () => string | undefined;
  apiUrl?: string;
  fetchFn?: typeof fetch;
}
```

- `new ResendMailService(config: ResendMailConfig)` - Defaults `apiUrl` to `"https://api.resend.com/emails"` and `fetchFn` to global `fetch`.
- `sendMail(message: MailMessage): Promise<void>` - Sends a `POST` JSON request with `Authorization: Bearer <apiKey>`.
  - Base64-encodes `string` or `Buffer` attachment `content` values (defaulting `filename` to `"attachment"`).
  - Throws an `Error` if `getApiKey()` returns `undefined`, if neither `message.from` nor `getFromAddress()` is provided, or if `response.ok` is `false`.

#### `ConsoleMailService`

- `new ConsoleMailService(log: (line: string) => void = console.info)`
- `sendMail(message: MailMessage): Promise<void>` - Formats recipients, subject, text, HTML byte length, and attachment count into a single log line.

### Provider and builder extensions

- `MailServiceProvider` - Extends `ServiceProvider`.
- `ApplicationBuilder.prototype.withMail(): this` - Registers `MailServiceProvider`.
- `ApplicationBuilder.prototype.withCommunication(): this` - Alias for `withMail()`.

## Practical usage examples

### Sending an email with `sendMail`

```ts
import { Application } from "@vepr/core";
import { sendMail } from "@vepr/mail";

const app = Application.configure().withMail().create();
await app.bootstrap();

await sendMail({
  to: { name: "Ada Lovelace", address: "ada@example.com" },
  subject: "Welcome to Vepr",
  text: "Your account is ready.",
  html: "<p>Your account is ready.</p>",
  attachments: [
    {
      filename: "welcome.txt",
      content: "Welcome!",
      contentType: "text/plain",
    },
  ],
});
```

### Resolving `IMailer` from the container

```ts
import { container } from "@vepr/core";
import { MAILER, type IMailer } from "@vepr/mail";

const mailer = await container.resolve<IMailer>(MAILER);
await mailer.sendMail({
  to: "user@example.com",
  subject: "Password reset",
  text: "Use code 123456 to reset your password.",
});
```

### Registering a custom transport

Set `MAIL_TRANSPORT=custom` and register an `IMailer` under `CUSTOM_MAILER` before `MailServiceProvider.boot()` runs:

```ts
import { ServiceProvider } from "@vepr/core";
import { CUSTOM_MAILER, type IMailer, type MailMessage } from "@vepr/mail";

class CustomOutboxMailer implements IMailer {
  async sendMail(message: MailMessage): Promise<void> {
    // Persist to an outbox table or call a custom provider SDK
  }
}

export class CustomMailProvider extends ServiceProvider {
  register(): void {
    this.container.register({
      token: CUSTOM_MAILER,
      useClass: CustomOutboxMailer,
      singleton: true,
    });
  }
}
```

### Testing with `bindMailContext`

```ts
import { bindMailContext, sendMail, type MailMessage } from "@vepr/mail";

const sent: MailMessage[] = [];

bindMailContext({
  mailer: {
    async sendMail(message) {
      sent.push(message);
    },
  },
});

await sendMail({
  to: "test@example.com",
  subject: "Test",
  text: "Hello",
});
```
