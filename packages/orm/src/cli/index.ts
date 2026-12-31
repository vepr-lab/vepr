import { ApplicationBuilder, ServiceProvider } from "@vepr/core";
import type { CommandEntry } from "@vepr/core/cli";
import { MakeMigrationCommand } from "./commands/make-migration.js";
import { MigrateCommand } from "./commands/migrate.js";
import { MigrateRollbackCommand } from "./commands/migrate-rollback.js";
import { MigrateStatusCommand } from "./commands/migrate-status.js";

export {
  MakeMigrationCommand,
  MigrateCommand,
  MigrateRollbackCommand,
  MigrateStatusCommand,
};

/**
 * Console-only provider registering `@vepr/orm` migration commands
 * (`make:migration`, `migrate`, `migrate:status`, `migrate:rollback`).
 *
 * Kept under `@vepr/orm/cli` so web runtime bundles never pull `@vepr/cli`.
 */
export class MigrationCliServiceProvider extends ServiceProvider {
  commands(): CommandEntry[] {
    return [
      MakeMigrationCommand,
      MigrateCommand,
      MigrateStatusCommand,
      MigrateRollbackCommand,
    ];
  }

  register(): void {}
}

declare module "@vepr/core" {
  interface ApplicationBuilder {
    withMigrationCli(): this;
  }
}

ApplicationBuilder.prototype.withMigrationCli = function (
  this: ApplicationBuilder,
): ApplicationBuilder {
  return this.use(MigrationCliServiceProvider);
};
