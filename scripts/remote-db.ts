// Operator step for a remote database (Lab 10) - run by hand, never inside a build:
//
//   npm run remote:db -- <env-file> <command> [--allow-local]
//
//   target         print where the commands would connect (host, database, role, TLS) - no passwords
//   status         prisma migrate status
//   migrate        prisma migrate deploy             (never migrate dev / reset / db push)
//   seed           prisma db seed -- --catalog-only  (4 categories + 100 products, no demo users)
//   grant-runtime  create/refresh the least-privilege runtime role and its grants
//   verify         server version, migrations, tables, constraints, collation, counts, runtime role rights
//
// <env-file> (git-ignored, e.g. .env.remote.production) holds:
//   MIGRATION_DATABASE_URL  direct (non-pooled) URL of the owner role - DDL rights, used only here
//   DATABASE_URL            pooled URL of the runtime role - the value configured in Vercel
//   RUNTIME_DB_ROLE         runtime role name, e.g. shop_app
//   RUNTIME_DB_PASSWORD     its password (openssl rand -base64 32)
//   EXPECTED_PG_MAJOR       optional, default 17 - verify fails on any other server major version
// The file is read into a separate object: the variables of this shell and the local .env are not
// overwritten, and the migration URL is passed to Prisma as DATABASE_URL only for that child process.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { parse } from "dotenv";
import pg from "pg";

const require = createRequire(import.meta.url);
const COMMANDS = ["target", "status", "migrate", "seed", "grant-runtime", "verify"] as const;
type Command = (typeof COMMANDS)[number];

const EXPECTED_TABLES = ["Category", "Product", "user", "session", "account", "verification", "Cart", "CartItem", "Order", "OrderItem"];

function fail(message: string): never {
  console.error(`remote-db: ${message}`);
  process.exit(1);
}

function describeUrl(name: string, raw: string | undefined) {
  if (!raw) return { name, line: `${name}: (not set)`, local: false, url: null as URL | null };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    fail(`${name} is not a valid URL`);
  }
  const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  const sslmode = url.searchParams.get("sslmode") ?? "(none)";
  const line =
    `${name}: role=${decodeURIComponent(url.username)} host=${url.hostname} port=${url.port || "5432"} ` +
    `db=${url.pathname.slice(1)} sslmode=${sslmode}${url.hostname.includes("-pooler") ? " (pooled)" : ""}`;
  return { name, line, local, url };
}

function prisma(args: string[], databaseUrl: string): void {
  const cli = require.resolve("prisma/build/index.js");
  const result = spawnSync(process.execPath, [cli, ...args], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  if (result.status !== 0) fail(`prisma ${args.join(" ")} failed (exit ${result.status}) - stop the release and diagnose; do not reset the database`);
}

async function withClient<T>(connectionString: string, run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

async function grantRuntime(migrationUrl: string, role: string, password: string): Promise<void> {
  if (!/^[a-z_][a-z0-9_]{2,40}$/.test(role)) fail("RUNTIME_DB_ROLE must be a lower-case identifier");
  if (password.length < 24) fail("RUNTIME_DB_PASSWORD must have at least 24 characters (openssl rand -base64 32)");
  await withClient(migrationUrl, async (client) => {
    const r = pg.escapeIdentifier(role);
    const { rows } = await client.query<{ owner: string; db: string; exists: boolean }>(
      `SELECT current_user AS owner, current_database() AS db, EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS exists`,
      [role],
    );
    const { owner, db, exists } = rows[0];
    const o = pg.escapeIdentifier(owner);
    await client.query("BEGIN");
    await client.query(`${exists ? "ALTER" : "CREATE"} ROLE ${r} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD ${pg.escapeLiteral(password)}`);
    await client.query(`GRANT CONNECT ON DATABASE ${pg.escapeIdentifier(db)} TO ${r}`);
    await client.query(`GRANT USAGE ON SCHEMA public TO ${r}`);
    await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${r}`);
    await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${r}`);
    await client.query(`REVOKE ALL ON TABLE "_prisma_migrations" FROM ${r}`);
    // Tables and sequences created by FUTURE migrations (run as the owner) get the same rights.
    await client.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${o} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${r}`);
    await client.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${o} IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${r}`);
    await client.query("COMMIT");
    console.log(`Runtime role ${role} ${exists ? "updated" : "created"} in ${db}: DML on all tables, USAGE/SELECT on sequences, no DDL, no access to _prisma_migrations.`);
  });
}

async function verify(migrationUrl: string, runtimeUrl: string | undefined, expectedMajor: string): Promise<void> {
  const problems: string[] = [];
  await withClient(migrationUrl, async (client) => {
    const version = (await client.query<{ v: string }>("SELECT current_setting('server_version') AS v")).rows[0].v;
    const migrations = (await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`)).rows[0].n;
    const tables = (await client.query<{ t: string }>(`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public'`)).rows.map((r) => r.t);
    const collation = (await client.query<{ c: string | null }>(`
      SELECT co.collname AS c FROM pg_attribute a
      JOIN pg_class cl ON cl.oid = a.attrelid AND cl.relname = 'Product'
      LEFT JOIN pg_collation co ON co.oid = a.attcollation
      WHERE a.attname = 'nameSortKey'`)).rows[0]?.c ?? null;
    const constraints = (await client.query<{ n: string }>(`SELECT conname AS n FROM pg_constraint WHERE connamespace = 'public'::regnamespace`)).rows.map((r) => r.n);
    const counts = (await client.query<Record<string, number>>(`
      SELECT (SELECT count(*)::int FROM "Category") AS categories, (SELECT count(*)::int FROM "Product") AS products,
             (SELECT count(*)::int FROM "user") AS users, (SELECT count(*)::int FROM "session") AS sessions,
             (SELECT count(*)::int FROM "Cart") AS carts, (SELECT count(*)::int FROM "CartItem") AS "cartItems"`)).rows[0];

    console.log(`server_version ${version}; applied migrations ${migrations}`);
    console.log(`tables: ${EXPECTED_TABLES.map((t) => `${t}${tables.includes(t) ? "" : " MISSING"}`).join(", ")}`);
    console.log(`Product.nameSortKey collation: ${collation}`);
    for (const name of ["cart_item_quantity_range", "CartItem_cartId_productId_key", "Cart_userId_key", "product_amount_nonnegative"]) {
      const present = constraints.includes(name) || (await client.query(`SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = $1`, [name])).rowCount === 1;
      console.log(`constraint/index ${name}: ${present ? "present" : "MISSING"}`);
      if (!present) problems.push(name);
    }
    console.log(`rows: ${JSON.stringify(counts)}`);
    if (version.split(".")[0] !== expectedMajor) problems.push(`server version ${version} (expected ${expectedMajor})`);
    if (EXPECTED_TABLES.some((t) => !tables.includes(t))) problems.push("missing tables");
    if (collation !== "C") problems.push(`collation ${collation}`);
  });

  if (runtimeUrl) {
    await withClient(runtimeUrl, async (client) => {
      const who = (await client.query<{ u: string }>("SELECT current_user AS u")).rows[0].u;
      const products = (await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM "Product"`)).rows[0].n;
      const rights = (await client.query<{ cart: boolean; orders: boolean; seq: boolean; migrations: boolean }>(`
        SELECT has_table_privilege('"CartItem"', 'SELECT,INSERT,UPDATE,DELETE') AS cart,
               has_table_privilege('"Order"', 'SELECT,INSERT') AS orders,
               has_sequence_privilege('order_number_seq', 'USAGE') AS seq,
               has_table_privilege('"_prisma_migrations"', 'SELECT') AS migrations`)).rows[0];
      await client.query("BEGIN");
      let ddl = "ALLOWED";
      try {
        await client.query(`CREATE TABLE "__ddl_probe" (x int)`);
      } catch (error) {
        ddl = (error as { code?: string }).code === "42501" ? "denied (42501)" : `error ${(error as { code?: string }).code}`;
      }
      await client.query("ROLLBACK");
      console.log(`runtime role ${who}: reads ${products} products; cart DML ${rights.cart}; orders ${rights.orders}; order_number_seq ${rights.seq}; _prisma_migrations ${rights.migrations}; CREATE TABLE ${ddl}`);
      if (ddl === "ALLOWED") problems.push("runtime role can run DDL");
      if (!rights.cart || !rights.orders || !rights.seq) problems.push("runtime role lacks DML/sequence rights");
      if (rights.migrations) problems.push("runtime role can read _prisma_migrations");
    });
  }
  if (problems.length > 0) fail(`verification failed: ${problems.join("; ")}`);
  console.log("verify: OK");
}

async function main(): Promise<void> {
  const [file, command] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const allowLocal = process.argv.includes("--allow-local");
  if (!file || !COMMANDS.includes(command as Command)) fail(`usage: npm run remote:db -- <env-file> <${COMMANDS.join("|")}> [--allow-local]`);

  let vars: Record<string, string>;
  try {
    vars = parse(readFileSync(file));
  } catch {
    fail(`cannot read ${file}`);
  }
  const migration = describeUrl("MIGRATION_DATABASE_URL", vars.MIGRATION_DATABASE_URL);
  const runtime = describeUrl("DATABASE_URL", vars.DATABASE_URL);
  console.log(`env file ${file}`);
  console.log(`  ${migration.line}`);
  console.log(`  ${runtime.line}`);
  if (!migration.url) fail("MIGRATION_DATABASE_URL is required");
  if ((migration.local || runtime.local) && !allowLocal) fail("refusing a localhost target without --allow-local (remote commands are meant for the cloud database)");
  for (const d of [migration, runtime]) {
    if (d.url && !d.local && d.url.searchParams.get("sslmode") !== "verify-full") fail(`${d.name} must use sslmode=verify-full (TLS with certificate and host verification)`);
  }

  const migrationUrl = vars.MIGRATION_DATABASE_URL;
  switch (command as Command) {
    case "target":
      return;
    case "status":
      return prisma(["migrate", "status"], migrationUrl);
    case "migrate":
      prisma(["migrate", "deploy"], migrationUrl);
      return prisma(["migrate", "status"], migrationUrl);
    case "seed":
      return prisma(["db", "seed", "--", "--catalog-only"], migrationUrl);
    case "grant-runtime":
      if (!vars.RUNTIME_DB_ROLE || !vars.RUNTIME_DB_PASSWORD) fail("RUNTIME_DB_ROLE and RUNTIME_DB_PASSWORD are required");
      return grantRuntime(migrationUrl, vars.RUNTIME_DB_ROLE, vars.RUNTIME_DB_PASSWORD);
    case "verify":
      // The course pins PostgreSQL 17; a different major must be declared in the env file (EXPECTED_PG_MAJOR).
      return verify(migrationUrl, vars.DATABASE_URL, vars.EXPECTED_PG_MAJOR ?? "17");
  }
}

main().catch((error: unknown) => {
  const { name, code } = error as { name?: string; code?: string };
  console.error(`remote-db: failed - ${name ?? "Error"}${code ? ` ${code}` : ""}: ${String((error as Error)?.message ?? error).replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[redacted-url]")}`);
  process.exit(1);
});
