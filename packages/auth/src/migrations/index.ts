import { runMigrations } from "@vepr/orm";
import * as m0001 from "./0001_create_auth_tables.js";
import * as m0002 from "./0002_create_auth_identities_and_oauth.js";
import * as m0003 from "./0003_create_auth_background_tables.js";

export const authMigrations = [m0001, m0002, m0003];

export async function runAuthMigrations(): Promise<void> {
  await runMigrations("auth", authMigrations);
}

export default authMigrations;
