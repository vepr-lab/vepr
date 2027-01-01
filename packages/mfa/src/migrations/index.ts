import { runMigrations } from "@vepr/orm";
import * as m0001 from "./0001_create_mfa_tables.js";

export const mfaMigrations = [m0001];

export async function runMfaMigrations(): Promise<void> {
  await runMigrations("mfa", mfaMigrations);
}

export default mfaMigrations;
