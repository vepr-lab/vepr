# Console and CLI commands (`@vepr/core/cli`)

`@vepr/core/cli` ships the console command runner and the `vepr` binary (`bun vepr <command>`).

## How the `vepr` console works

When you run `bun vepr <command>` from your project directory, `ConsoleApplication` executes a deterministic single-command lifecycle:

1. **Resolves the project root and environment**: Walks up from the current working directory (or `--cwd <path>`) to locate your project's `package.json`, sets `process.env.VEPR_CLI = "1"`, and loads `.env` and `.env.<env>` files before importing application code.
2. **Binds in-memory transport fallbacks**: Registers `MemoryCookieStore` (`COOKIE_STORE`) and `MemoryRequestContext` (`REQUEST_CONTEXT`) in the IoC container before bootstrap so services can be resolved outside an HTTP request scope without triggering `next/headers` errors.
3. **Discovers and boots your composition root**: Loads `lib/vepr.ts` (or a dedicated console entry file) via `jiti` with JSX and `tsconfig.json` path alias support, calls `await app.bootstrap()`, and harvests `Command` definitions from every registered `ServiceProvider.commands()` method.
4. **Parses arguments and runs the command**: Matches CLI arguments and flags against the target command's `static signature`, injects `CommandContext` (`this.context`), and invokes `handle(input, output)`.
5. **Shuts down cleanly**: Always calls `await app.shutdown()` in a `finally` block so database connection pools and background listeners close cleanly before the process exits.

## Built-in and ecosystem CLI commands

Run `bun vepr list` to inspect all commands registered in your application. `@vepr/core/cli` provides five built-in commands, and ecosystem providers (such as `MigrationCliServiceProvider` in `@vepr/orm/cli`) automatically register their own commands when added to `lib/vepr.ts`:

| Command | Source package | Description |
| :--- | :--- | :--- |
| `vepr list` | `@vepr/core/cli` | Lists all registered console commands grouped by namespace. |
| `vepr help [command]` | `@vepr/core/cli` | Displays usage signature, arguments, and options for a command. |
| `vepr about` | `@vepr/core/cli` | Prints environment, runtime, and registered provider diagnostics. |
| `vepr config:show [key]` | `@vepr/core/cli` | Displays merged `ConfigService` values with sensitive secrets redacted. |
| `vepr make:command <name>` | `@vepr/core/cli` | Scaffolds a new CLI command class in your project. |
| `vepr make:migration <name>` | `@vepr/orm` | Creates a timestamped database migration file in `migrations/`. |
| `vepr migrate` | `@vepr/orm` | Executes pending database migrations. |
| `vepr migrate:status` | `@vepr/orm` | Shows applied and pending migrations. |
| `vepr migrate:rollback` | `@vepr/orm` | Rolls back the last migration batch (`--force` skips confirmation). |

### Global console flags

The `vepr` runner recognizes global flags anywhere in `argv` before handing remaining tokens to the command:

| Flag | Shorthand | Description |
| :--- | :--- | :--- |
| `--cwd <path>` | - | Runs the console against a specific project root directory. |
| `--env <name>` | `-e` | Overrides `NODE_ENV` and loads `.env.<name>`. |
| `--force` | - | Waives interactive confirmation prompts (`this.context.flags.force = true`) for CI runs. |
| `--no-interaction` | `-n` | Disables interactive prompts (`ask()` uses default values or fails fast). |
| `--quiet` | `-q` | Suppresses informational and table output while preserving warnings and errors. |
| `--verbose` | `-v` | Enables `DEBUG=1` and prints full error stack traces. |
| `--help` | `-h` | Prints usage information for the target command. |
| `--version` | `-V` | Prints the installed `@vepr/core` version. |

## Writing a custom CLI command

Scaffold a new command with `bun vepr make:command SeedDemo` or create a class extending `Command` from `@vepr/core/cli`. Declare `static signature` and `static description`, and implement `handle(input, output)`:

```ts
// lib/commands/seed-demo.command.ts
import { Command, type CommandInput, type Output } from "@vepr/core/cli";

export class SeedDemoCommand extends Command {
  static override signature =
    "app:seed {--count=10 : Number of records} {--f|force : Skip confirmation prompt}";
  static override description = "Seed sample records into the database";

  async handle(input: CommandInput, output: Output): Promise<number> {
    const count = Number(input.option("count") ?? 10);

    if (!input.flag("force") && !this.context.flags.force) {
      const confirmed = await output.confirm(`Seed ${count} sample records?`);
      if (!confirmed) {
        output.warn("Seeding cancelled.");
        return 0;
      }
    }

    output.info(
      `Seeding ${count} records in ${this.context.env} environment...`,
    );
    output.success("Sample records created.");
    return 0;
  }
}
```

### Registering commands

You can register custom commands either directly on your `ApplicationBuilder` in `lib/vepr.ts` using `.withCommands([...])`, or inside a `ServiceProvider` by implementing the `commands()` method:

```ts
// lib/vepr.ts
import { Application } from "@vepr/core";
import { SeedDemoCommand } from "./commands/seed-demo.command";

export const app = Application.configure()
  .withCommands([SeedDemoCommand])
  .create();
```

If you package commands inside a reusable module `ServiceProvider`, return them from `commands()`:

```ts
import { ServiceProvider } from "@vepr/core";
import type { CommandEntry } from "@vepr/core/cli";
import { SeedDemoCommand } from "./commands/seed-demo.command";

export class DemoServiceProvider extends ServiceProvider {
  commands(): CommandEntry[] {
    return [SeedDemoCommand];
  }

  register(): void {}
}
```

## Next steps

Explore [IoC and service providers](./ioc-and-providers.md) or [Testing Vepr applications](../guides/testing.md) to learn how CLI commands and providers work together.
