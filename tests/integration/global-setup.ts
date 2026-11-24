// Runs once before the integration suite: recreates the *_test database from the committed
// migrations (drop schema -> `prisma migrate deploy`). Every run therefore proves that schema,
// constraints and collation come from the migration history alone ("migrations on an empty database").
import "dotenv/config";

import { recreateFromMigrations } from "@/scripts/lib/scratch-database";
import { testDatabaseUrl } from "./test-database";

export default async function setup(): Promise<void> {
  await recreateFromMigrations(testDatabaseUrl());
}
