import { runMigrations } from "@vepr/orm";
import * as m0001 from "./0001_create_rbac_tables.js";

export const rbacMigrations = [m0001];

export async function runRbacMigrations(): Promise<void> {
  await runMigrations("rbac", rbacMigrations);
}

export default rbacMigrations;
