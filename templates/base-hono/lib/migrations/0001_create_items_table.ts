import type { Schema } from "@vepr/orm";

export const createItemsTable = {
  name: "0001_create_items_table",
  async up(_db: unknown, schema: Schema) {
    await schema.createTable("items", (table) => {
      table.text("id").primaryKey();
      table.text("title").notNull();
      table.boolean("completed").notNull().default(false);
      table.timestamp("created_at").notNull().defaultNow();
      table.timestamp("updated_at");
    });
  },
  async down(_db: unknown, schema: Schema) {
    await schema.dropTable("items");
  },
};
