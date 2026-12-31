import { runSeeders } from "@vepr/orm";
import { app, bootstrap } from "@/lib/vepr";
import { DatabaseSeeder } from "./DatabaseSeeder";

async function main() {
  await bootstrap();
  await runSeeders(DatabaseSeeder);
  await app.shutdown();
  console.log("Database seeded successfully.");
}

main().catch(async (err) => {
  console.error("Failed to seed database:", err);
  await app.shutdown().catch(() => {});
  process.exit(1);
});
