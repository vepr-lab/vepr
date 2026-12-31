import type { Schema } from "@vepr/orm";

export const createArticlesTable = {
  name: "0001_create_articles_table",
  async up(_db: any, schema: Schema) {
    await schema.createTable("articles", (table) => {
      table.text("id").primaryKey();
      table.text("title").notNull();
      table.text("slug").notNull().unique();
      table.text("excerpt");
      table.text("content").notNull();
      table.boolean("published").notNull().default(false);
      table
        .text("author_id")
        .notNull()
        .references("users", "id")
        .onDelete("CASCADE");
      table.timestamp("created_at").notNull().defaultNow();
      table.timestamp("updated_at");
    });
  },
  async down(_db: any, schema: Schema) {
    await schema.dropTable("articles");
  },
};
