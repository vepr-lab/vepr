import type { Schema } from "@vepr/orm";

export const name = "0002_rbac_v2";

export async function up(_db: any, schema: Schema) {
  // Add ownership columns to roles table (best-effort).
  try {
    await schema.table("roles", (table: any) => {
      table.text("owner");
      table.text("tenant_id");
      table.boolean("assignable_by_tenants");
      table.boolean("active");
    });
  } catch {
    // ignore if columns exist
  }

  // Add metadata column to permissions table (best-effort).
  try {
    await schema.table("permissions", (table: any) => {
      table.text("metadata");
    });
  } catch {
    // ignore
  }

  await schema.createTable("role_assignments", (table: any) => {
    table.text("id");
    table.primary(["id"]);
    table.text("subject_type").notNull();
    table.text("subject_id").notNull();
    table
      .text("role_id")
      .notNull()
      .references("roles", "id")
      .onDelete("CASCADE");
    table.text("tenant_id");
    table.text("scope_type");
    table.text("scope_id");
    table.text("status").notNull().default("active");
    table.text("effective_from");
    table.text("expires_at");
    table.text("metadata");
    table.text("created_at").notNull();
    table.text("created_by_type");
    table.text("created_by_id");
    table.text("updated_at");
  });

  await schema.createTable("permission_grants", (table: any) => {
    table.text("id");
    table.primary(["id"]);
    table.text("subject_type").notNull();
    table.text("subject_id").notNull();
    table.text("permission").notNull();
    table.text("effect").notNull().default("allow");
    table.text("tenant_id");
    table.text("scope_type");
    table.text("scope_id");
    table.text("status").notNull().default("active");
    table.text("expires_at");
    table.text("created_at").notNull();
  });

  await schema.createTable("role_hierarchy", (table: any) => {
    table
      .text("parent_role_id")
      .notNull()
      .references("roles", "id")
      .onDelete("CASCADE");
    table
      .text("child_role_id")
      .notNull()
      .references("roles", "id")
      .onDelete("CASCADE");
    table.primary(["parent_role_id", "child_role_id"]);
  });

  await schema.createTable("rbac_audit", (table: any) => {
    table.text("id");
    table.primary(["id"]);
    table.text("actor_type");
    table.text("actor_id");
    table.text("action").notNull();
    table.text("target_type");
    table.text("target_id");
    table.text("tenant_id");
    table.text("scope_type");
    table.text("scope_id");
    table.text("correlation_id");
    table.text("payload");
    table.text("created_at").notNull();
  });
}

export async function down(_db: any, schema: Schema) {
  await schema.dropTable("rbac_audit");
  await schema.dropTable("role_hierarchy");
  await schema.dropTable("permission_grants");
  await schema.dropTable("role_assignments");
}
