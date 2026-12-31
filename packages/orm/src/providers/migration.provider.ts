import { ServiceProvider } from "@vepr/core";
import { APP_MIGRATIONS } from "../connection/tokens.js";
import { runMigrations } from "../migrations/runner.js";

export class MigrationServiceProvider extends ServiceProvider {
  private migrations?: any[];

  constructor(container: any, migrations?: any[]) {
    super(container);
    this.migrations = migrations;
  }

  register(): void {
    if (this.migrations?.length) {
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

  async boot(): Promise<void> {
    // Under the console (`VEPR_CLI=1`) migrations are an explicit action: the
    // `vepr migrate` command runs them, and every other command - `list`
    // included - must leave the database untouched.
    if (process.env.VEPR_CLI === "1") return;

    let appMigrations: any[] | undefined = this.migrations;

    if (!appMigrations?.length) {
      if (this.container.has(APP_MIGRATIONS)) {
        appMigrations = await this.container.resolve<any[]>(APP_MIGRATIONS);
      } else if (this.container.has("AppMigrations")) {
        appMigrations = await this.container.resolve<any[]>("AppMigrations");
      }
    }

    if (appMigrations?.length) {
      await runMigrations("app", appMigrations);
    }
  }
}
