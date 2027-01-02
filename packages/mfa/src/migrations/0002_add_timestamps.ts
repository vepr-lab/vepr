import type { Schema } from "@vepr/orm";

export const name = "0002_add_timestamps";

export async function up(_db: any, schema: Schema) {
  const knex = schema.knex;

  if (!(await schema.hasColumn("mfa_challenges", "updated_at"))) {
    await knex.schema.alterTable("mfa_challenges", (table: any) => {
      table.timestamp("updated_at");
    });
  }

  if (!(await schema.hasColumn("mfa_verifications", "created_at"))) {
    await knex.schema.alterTable("mfa_verifications", (table: any) => {
      table.timestamp("created_at").defaultTo(knex.fn.now());
    });
  }
  if (!(await schema.hasColumn("mfa_verifications", "updated_at"))) {
    await knex.schema.alterTable("mfa_verifications", (table: any) => {
      table.timestamp("updated_at");
    });
  }

  if (!(await schema.hasColumn("mfa_recovery_codes", "updated_at"))) {
    await knex.schema.alterTable("mfa_recovery_codes", (table: any) => {
      table.timestamp("updated_at");
    });
  }
}

export async function down(_db: any, _schema: Schema) {
  // no-op
}
