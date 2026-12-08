// Recreates a local scratch database (*_test) from the committed migrations.
// Used by the integration test setup and the EXPLAIN benchmark. Never points at real data:
// assertSafeTestDatabaseUrl() rejects non-local hosts, names without "_test" and DATABASE_URL.
import { execFileSync } from "node:child_process";
import { Client } from "pg";

export function assertSafeTestDatabaseUrl(url: string): URL {
  const parsed = new URL(url);
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const appUrl = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;

  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname)) {
    throw new Error(`Refusing to touch a non-local database host "${parsed.hostname}".`);
  }
  if (!/_test$/.test(name)) {
    throw new Error(`Refusing to use database "${name}": its name must end with "_test".`);
  }
  if (appUrl && appUrl.hostname === parsed.hostname && appUrl.port === parsed.port && appUrl.pathname === parsed.pathname) {
    throw new Error("The scratch database URL points at the same database as DATABASE_URL.");
  }
  return parsed;
}

/** Same server and credentials, another database name. */
export function withDatabaseName(url: string, name: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

/**
 * 1. creates the database if needed, 2. drops and recreates schema "public" (an EMPTY database),
 * 3. applies the committed migrations with `prisma migrate deploy` (never `migrate dev`/`reset`).
 */
export async function recreateFromMigrations(url: string): Promise<void> {
  const target = assertSafeTestDatabaseUrl(url);
  const databaseName = decodeURIComponent(target.pathname.slice(1));

  const admin = new URL(target);
  admin.pathname = "/postgres";
  admin.search = "";
  const adminClient = new Client({ connectionString: admin.toString() });
  await adminClient.connect();
  try {
    const exists = await adminClient.query("select 1 from pg_database where datname = $1", [databaseName]);
    if (exists.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${databaseName.replaceAll('"', '""')}"`);
    }
  } finally {
    await adminClient.end();
  }

  const client = new Client({ connectionString: target.toString() });
  await client.connect();
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");
  } finally {
    await client.end();
  }

  // The local CLI from node_modules (never a downloaded one). DATABASE_URL is overridden for the
  // child process only; prisma.config.ts loads .env with dotenv, which does not override it.
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: target.toString() },
    stdio: "pipe",
  });
}
