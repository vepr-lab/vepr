import { runMigrations } from "@vepr/orm";
import * as m0001 from "./0001_create_rbac_tables.js";
import * as m0002 from "./0002_rbac_v2.js";

export const rbacMigrations = [m0001, m0002];

export async function runRbacMigrations(): Promise<void> {
  await runMigrations("rbac", rbacMigrations);
}

export default rbacMigrations;
