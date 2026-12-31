import { Application, CacheServiceProvider } from "@vepr/core";
import { HonoTransportServiceProvider } from "@vepr/core/hono";
import { DatabaseServiceProvider } from "@vepr/orm";
import { MigrationCliServiceProvider } from "@vepr/orm/cli";
import { createItemsTable } from "./migrations/0001_create_items_table";

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = "./dev.sqlite";
}

export const app = Application.configure()
  .use(HonoTransportServiceProvider)
  .use(CacheServiceProvider)
  .use(DatabaseServiceProvider)
  .use(MigrationCliServiceProvider)
  .withMigrations([createItemsTable])
  .create();

let bootstrapPromise: Promise<void> | null = null;

/**
 * Main system bootstrap function.
 * Safe for concurrent invocations across Hono routes and middleware.
 */
export async function bootstrap(): Promise<void> {
  if (app.isBootstrapped()) {
    return;
  }
  if (!bootstrapPromise) {
    bootstrapPromise = app.bootstrap().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}
