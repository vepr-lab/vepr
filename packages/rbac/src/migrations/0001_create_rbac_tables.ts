import type { Schema } from "@vepr/orm";

export const name = "0001_create_rbac_tables";

export async function up(_db: any, schema: Schema) {
  // 1. Roles table
  await schema.createTable("roles", (table) => {
    table.text("id").primaryKey();
    table.text("name").notNull().unique();
    table.text("description");
  });

  // 2. Permissions table
  await schema.createTable("permissions", (table) => {
    table.text("id").primaryKey();
    table.text("name").notNull().unique();
    table.text("description");
  });

  // 3. Users to Roles (Pivot)
  await schema.createTable("users_to_roles", (table) => {
    table.text("user_id").notNull();
    table
      .text("role_id")
      .notNull()
      .references("roles", "id")
      .onDelete("CASCADE");
    table.primary(["user_id", "role_id"]);
  });

  // 4. Users to Permissions (Pivot)
  await schema.createTable("users_to_permissions", (table) => {
    table.text("user_id").notNull();
    table
      .text("permission_id")
      .notNull()
      .references("permissions", "id")
      .onDelete("CASCADE");
    table.primary(["user_id", "permission_id"]);
  });

  // 5. Roles to Permissions (Pivot)
  await schema.createTable("roles_to_permissions", (table) => {
    table
      .text("role_id")
      .notNull()
      .references("roles", "id")
      .onDelete("CASCADE");
    table
      .text("permission_id")
      .notNull()
      .references("permissions", "id")
      .onDelete("CASCADE");
    table.primary(["role_id", "permission_id"]);
  });
}

export async function down(_db: any, schema: Schema) {
  await schema.dropTable("roles_to_permissions");
  await schema.dropTable("users_to_permissions");
  await schema.dropTable("users_to_roles");
  await schema.dropTable("permissions");
  await schema.dropTable("roles");
}
