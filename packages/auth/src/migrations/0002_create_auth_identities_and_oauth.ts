import type { Schema } from "@vepr/orm";

export const name = "0002_create_auth_identities_and_oauth";

export async function up(db: any, schema: Schema) {
  await schema.createTable("auth_identities", (table) => {
    table.text("id").primaryKey();
    table
      .text("user_id")
      .notNull()
      .references("users", "id")
      .onDelete("CASCADE");
    table.text("strategy_id").notNull();
    table.text("provider_id").notNull().default("");
    table.text("provider_user_id").notNull();
    table.text("secret");
    table.json("metadata");
    table.timestamp("created_at").notNull().defaultNow();
    table.timestamp("updated_at");
    table.unique(["strategy_id", "provider_id", "provider_user_id"]);
  });

  await schema.createTable("auth_oauth_states", (table) => {
    table.text("id").primaryKey();
    table.text("state_hash").notNull().unique();
    table.text("provider_id").notNull();
    table.text("strategy_id").notNull().default("oauth");
    table.text("code_verifier").notNull();
    table.text("nonce");
    table.text("redirect_uri").notNull();
    table.text("return_to");
    table.text("link_user_id");
    table.timestamp("expires_at").notNull();
    table.timestamp("consumed_at");
    table.timestamp("created_at").notNull().defaultNow();
  });

  // Migrate existing users with a password into credentials identities.
  const users: Array<Record<string, any>> = await db("users").select(
    "id",
    "email",
    "password",
  );

  const identityRows = users
    .filter(
      (user) => typeof user.password === "string" && user.password.length > 0,
    )
    .map((user) => {
      const normalizedEmail = String(user.email).toLowerCase().trim();
      return {
        id: crypto.randomUUID(),
        user_id: user.id,
        strategy_id: "credentials",
        provider_id: "",
        provider_user_id: normalizedEmail,
        secret: user.password,
        metadata: JSON.stringify({ email: normalizedEmail, migrated: true }),
      };
    });

  if (identityRows.length > 0) {
    await db("auth_identities").insert(identityRows);
  }
}

export async function down(_db: any, schema: Schema) {
  await schema.dropTable("auth_oauth_states");
  await schema.dropTable("auth_identities");
}
