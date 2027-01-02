import { runMigrations } from "@vepr/orm";
import * as m0001 from "./0001_create_mfa_tables.js";
import * as m0002 from "./0002_add_timestamps.js";

export const mfaMigrations = [m0001, m0002];

export async function runMfaMigrations(): Promise<void> {
  await runMigrations("mfa", mfaMigrations);
}

export default mfaMigrations;
