import type { Schema } from "@vepr/orm";

export const name = "0001_create_auth_tables";

export async function up(_db: any, schema: Schema) {
  // 1. Users table
  await schema.createTable("users", (table) => {
    table.text("id").primaryKey();
    table.text("email").notNull().unique();
    table.text("name").notNull();
    table.text("password");
    table.text("image");
    table.bytea("recovery_code").notNull();
    table.timestamp("email_verified_at");
    table.timestamp("created_at").notNull().defaultNow();
    table.timestamp("updated_at");
  });

  // 2. Sessions table
  await schema.createTable("sessions", (table) => {
    table.text("id").primaryKey();
    table
      .text("user_id")
      .notNull()
      .references("users", "id")
      .onDelete("CASCADE");
    table.json("metadata");
    table.timestamp("expires_at").notNull();
    table.timestamp("created_at").notNull().defaultNow();
    table.timestamp("updated_at");
  });

  // 3. Email Verification Requests
  await schema.createTable("verification_requests", (table) => {
    table.text("id").primaryKey();
    table.text("email").notNull();
    table.text("code").notNull();
    table
      .text("user_id")
      .notNull()
      .references("users", "id")
      .onDelete("CASCADE");
    table.timestamp("expires_at").notNull();
    table.timestamp("created_at").notNull().defaultNow();
    table.timestamp("updated_at");
  });

  // 4. Password Reset Sessions
  await schema.createTable("reset_sessions", (table) => {
    table.text("id").primaryKey();
    table.text("email").notNull();
    table.text("code").notNull();
    table.boolean("email_verified").default(false);
    table
      .text("user_id")
      .notNull()
      .references("users", "id")
      .onDelete("CASCADE");
    table.timestamp("expires_at").notNull();
    table.timestamp("created_at").notNull().defaultNow();
    table.timestamp("updated_at");
  });
}

export async function down(_db: any, schema: Schema) {
  await schema.dropTable("reset_sessions");
  await schema.dropTable("verification_requests");
  await schema.dropTable("sessions");
  await schema.dropTable("users");
}
