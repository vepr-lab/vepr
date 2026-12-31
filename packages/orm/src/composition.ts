import {
  ApplicationBuilder,
  type Container,
  ServiceProvider,
} from "@vepr/core";
import { APP_MIGRATIONS } from "./connection/tokens.js";
import {
  type DatabaseProviderConfig,
  DatabaseServiceProvider,
} from "./providers/database.provider.js";
import { MigrationServiceProvider } from "./providers/migration.provider.js";

declare module "@vepr/core" {
  interface ApplicationBuilder {
    /**
     * Registers {@link DatabaseServiceProvider} with the application.
     */
    withDatabase(config?: DatabaseProviderConfig): this;

    /**
     * Registers host application migrations with IoC and configures MigrationServiceProvider.
     */
    withMigrations(migrations: any[]): this;
  }
}

class MigrationsConfigProvider extends ServiceProvider {
  private migrations: any[];

  constructor(container: any, migrations: any[] = []) {
    super(container);
    this.migrations = migrations;
  }

  register(): void {
    this.container.register({
      token: APP_MIGRATIONS,
      useValue: this.migrations,
    });
    this.container.register({
      token: "AppMigrations",
      useValue: this.migrations,
    });
  }
}

if (!(ApplicationBuilder.prototype as any).withDatabase) {
  ApplicationBuilder.prototype.withDatabase = function (
    this: ApplicationBuilder,
    config?: DatabaseProviderConfig,
  ) {
    return this.use((c: Container) => new DatabaseServiceProvider(c, config));
  };
}

if (!(ApplicationBuilder.prototype as any).withMigrations) {
  ApplicationBuilder.prototype.withMigrations = function (migrations: any[]) {
    return this.use((c) => new MigrationsConfigProvider(c, migrations)).use(
      MigrationServiceProvider,
    );
  };
}

export { MigrationsConfigProvider };
