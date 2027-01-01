import type { Schema } from "@vepr/orm";

export const name = "0003_create_auth_background_tables";

export async function up(_db: any, schema: Schema) {
  await schema.createTable("auth_outbox", (table) => {
    table.text("id").primaryKey();
    table.text("job_name").notNull();
    table.text("payload").notNull();
    table.text("options");
    table.text("dedupe_key").unique();
    table.integer("attempts").notNull().default(0);
    table.bigint("available_at").notNull().default(0);
    table.bigint("claimed_until");
    table.timestamp("dispatched_at");
    table.text("last_error");
    table.timestamp("created_at").notNull().defaultNow();
  });

  await schema.createTable("auth_notifications", (table) => {
    table.text("id").primaryKey();
    table.text("kind").notNull();
    table.text("recipient").notNull();
    table.text("payload_encrypted").notNull();
    table.text("status").notNull().default("pending");
    table.text("dedupe_key").unique();
    table.integer("attempts").notNull().default(0);
    table.bigint("processing_started_at");
    table.timestamp("sent_at");
    table.text("last_error");
    table.timestamp("created_at").notNull().defaultNow();
  });

  await schema.createTable("auth_maintenance_state", (table) => {
    table.text("name").primaryKey();
    table.bigint("next_run_at").notNull().default(0);
    table.bigint("locked_until");
    table.timestamp("updated_at");
  });
}

export async function down(_db: any, schema: Schema) {
  await schema.dropTable("auth_maintenance_state");
  await schema.dropTable("auth_notifications");
  await schema.dropTable("auth_outbox");
}
