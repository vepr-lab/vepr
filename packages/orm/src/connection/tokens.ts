import type { Token } from "@vepr/core";
import type { Knex } from "knex";

/**
 * IoC Token for primary Knex database connection instance.
 */
export const DATABASE: Token<Knex> = Symbol.for("vepr:kernel:database");

/**
 * IoC Token for application database migrations array.
 */
export const APP_MIGRATIONS: Token<any[]> = Symbol.for(
  "vepr:kernel:app-migrations",
);
