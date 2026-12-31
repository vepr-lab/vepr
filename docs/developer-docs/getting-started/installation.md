# Installation and scaffolding

You can start a new Vepr project in seconds using the official `create-vepr` scaffolding CLI, or install individual `@vepr/*` packages into an existing Next.js, Node.js, or Bun application.

## Prerequisites

Before installing Vepr, verify that your development environment meets the following requirements:

- **Node.js 24+** or **Bun 1.2+** (Bun is recommended for workspace scripts and the `vepr` CLI).
- **Next.js 16** with the App Router and **React 19** when building full-stack Next.js web applications.
- For SQLite development (`better-sqlite3`), standard C/C++ build tools if prebuilt binaries are unavailable for your operating system.

## Scaffold a new project with `create-vepr`

The fastest way to create a new application is with `create-vepr`. It initializes a ready-to-run workspace from the built-in starter template:

- **`basic-next`**: Next.js 16 App Router starter preconfigured with `@vepr/core`, `@vepr/core/next`, Tailwind CSS v4, TypeScript, `lib/vepr.ts`, and `instrumentation.ts`.
- **`base-hono`**: Hono API starter preconfigured with `@vepr/core`, `@vepr/core/hono` (`HonoTransportServiceProvider`, `veprHonoMiddleware`), `@vepr/orm`, migrations, and validation.

Run the initializer with your preferred package manager:

```bash
# Using Bun (recommended)
bun create vepr@latest my-app

# Using pnpm
pnpm create vepr@latest my-app

# Using npm
npm create vepr@latest my-app
```

When run in an interactive terminal without flags, `create-vepr` prompts you for the project directory name and template selection.

### CLI options

Pass command-line flags to `create-vepr` for non-interactive setups or custom templates:

| Flag                | Description                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `--name <name>`     | Specify the project name up front, skipping the interactive name prompt.                  |
| `--template <name>` | Select a built-in template (`basic-next` for Next.js App Router, `base-hono` for Hono). |
| `--example <url>`   | Scaffold from a GitHub repository URL or branch subfolder instead of a built-in template. |
| `--choose`          | Force interactive template selection even when a default template is available.           |
| `--skip-install`    | Generate project files without running package installation.                              |
| `--help`, `-h`      | Print usage information and available flags.                                              |

For example, to scaffold a Next.js project non-interactively:

```bash
# Next.js App Router starter
bun create vepr@latest my-app --template basic-next
```

Once scaffolding finishes, start the development server:

```bash
cd my-app
bun dev
```

## Add Vepr to an existing TypeScript project

If you already have a Next.js or Node.js/Bun project, you can install `@vepr/core` and only the feature packages you need.

### 1. Install `@vepr/core`

Every Vepr package builds on top of `@vepr/core`:

```bash
bun add @vepr/core
```

### 2. Install optional feature packages

Install additional packages based on your application's requirements:

```bash
# Database ORM + SQLite driver (or pg / mysql2)
bun add @vepr/orm better-sqlite3

# Authentication, sessions, and optional RBAC
bun add @vepr/auth @vepr/rbac

# CLI and optional Redis cache driver
bun add @vepr/cache-redis

# Internationalization, mail, settings, storage, and UI components
bun add @vepr/intl @vepr/mail @vepr/settings @vepr/storage @vepr/ui

# Optional SQL database or Redis drivers for background job queues
bun add @vepr/queue-database @vepr/queue-redis
```

<!-- prettier-ignore -->
> [!NOTE]
> `@vepr/orm` declares database drivers (`better-sqlite3`, `pg`, `mysql2`) as optional peer dependencies. Install the driver that matches your `DB_CLIENT` configuration.

### 3. Enable TypeScript decorator metadata

If you use the `@Injectable()` and `@Inject()` decorators from `@vepr/core`, ensure `experimentalDecorators` is enabled in your `tsconfig.json`:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  }
}
```

## Next steps

Now that your packages are installed, configure your application composition root:

- [Your first application](./first-application.md) - create a composition root, register transport and feature providers, and boot the container.
- [Next.js integration](./nextjs-integration.md) - connect Vepr to Next.js `instrumentation.ts`, Server Components, and Server Actions.
