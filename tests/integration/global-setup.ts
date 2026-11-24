// Runs once before the integration suite:
//   1. checks that TEST_DATABASE_URL is a local *_test database (never the app database),
//   2. creates that database if it does not exist yet,
//   3. drops and recreates its "public" schema - an EMPTY database,
//   4. applies the committed migrations with `prisma migrate deploy` (no `migrate dev`, no reset),
// so every run proves that schema, constraints and collation come from the migration history alone.
import "dotenv/config";

import { execFileSync } from "node:child_process";
import { Client } from "pg";
import { testDatabaseUrl } from "./test-database";

export default async function setup(): Promise<void> {
  const url = new URL(testDatabaseUrl());
  const databaseName = decodeURIComponent(url.pathname.slice(1));

  // Maintenance connection to the default "postgres" database of the same server.
  const admin = new URL(url);
  admin.pathname = "/postgres";
  admin.search = "";
  const adminClient = new Client({ connectionString: admin.toString() });
  await adminClient.connect();
  try {
    const exists = await adminClient.query("select 1 from pg_database where datname = $1", [databaseName]);
    if (exists.rowCount === 0) {
      // Identifier comes from the validated *_test name; quote it defensively anyway.
      await adminClient.query(`CREATE DATABASE "${databaseName.replaceAll('"', '""')}"`);
    }
  } finally {
    await adminClient.end();
  }

  const testClient = new Client({ connectionString: url.toString() });
  await testClient.connect();
  try {
    await testClient.query("DROP SCHEMA IF EXISTS public CASCADE");
    await testClient.query("CREATE SCHEMA public");
  } finally {
    await testClient.end();
  }

  // The local CLI from node_modules, never a downloaded one. DATABASE_URL is overridden for this
  // child process only; prisma.config.ts loads .env with dotenv, which does not override it.
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: "pipe",
  });
}
