import type { Schema } from "@vepr/orm";

export const name = "0001_create_mfa_tables";

export async function up(_db: any, schema: Schema) {
  await schema.createTable("mfa_factors", (table) => {
    table.text("id").primaryKey();
    table.text("user_id").notNull();
    table.text("driver_id").notNull();
    table.text("type").notNull();
    table.text("name");
    table.text("secret_encrypted");
    table.text("credential_id");
    table.text("public_key");
    table.integer("counter");
    table.json("transports");
    table.text("aaguid");
    table.integer("last_used_counter");
    table.timestamp("created_at").notNull().defaultNow();
    table.timestamp("updated_at");
  });
  await schema.createTable("mfa_challenges", (table) => {
    table.text("id").primaryKey();
    table.text("user_id").notNull();
    table.text("session_id").notNull();
    table.text("operation").notNull();
    table.text("driver_id").notNull();
    table.text("factor_id");
    table.text("challenge").notNull();
    table.timestamp("expires_at").notNull();
    table.timestamp("consumed_at");
    table.timestamp("created_at").notNull().defaultNow();
    table.timestamp("updated_at");
  });
  await schema.createTable("mfa_verifications", (table) => {
    table.text("id").primaryKey();
    table.text("user_id").notNull();
    table.text("session_id").notNull();
    table.text("operation").notNull();
    table.text("method").notNull();
    table.text("driver_id").notNull();
    table.text("factor_id").notNull();
    table.timestamp("verified_at").notNull();
    table.timestamp("expires_at").notNull();
    table.timestamp("created_at").notNull().defaultNow();
    table.timestamp("updated_at");
  });
  await schema.createTable("mfa_recovery_codes", (table) => {
    table.text("id").primaryKey();
    table.text("user_id").notNull();
    table.text("code_hash").notNull();
    table.timestamp("used_at");
    table.timestamp("created_at").notNull().defaultNow();
    table.timestamp("updated_at");
  });
}

export async function down(_db: any, schema: Schema) {
  await schema.dropTable("mfa_recovery_codes");
  await schema.dropTable("mfa_verifications");
  await schema.dropTable("mfa_challenges");
  await schema.dropTable("mfa_factors");
}
