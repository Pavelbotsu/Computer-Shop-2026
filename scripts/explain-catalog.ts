// Extension "indexes and queries" (Lab 08): EXPLAIN (ANALYZE, BUFFERS) of the catalog query on a
// large synthetic data set, before and after candidate indexes.
//   npm run bench:explain [-- <rows>]          default 200000 rows
// Works on a separate scratch database (computer_shop_bench_test) rebuilt from the migrations;
// it never touches DATABASE_URL or the integration-test database.
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { Client } from "pg";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { requireEnvUrl } from "@/lib/prisma/create-client";
import { createPrismaProductRepository, productOrderBy, productWhere } from "@/lib/products/prisma-repository";
import type { ProductCriteria } from "@/lib/products/types";
import { recreateFromMigrations, withDatabaseName } from "./lib/scratch-database";

const ROWS = Number(process.argv[2] ?? 200_000);
const RUNS = 5;
const CRITERIA: ProductCriteria = { type: "gpu", stock: "available", sort: "name" };

interface CapturedQuery {
  label: string;
  sql: string;
  params: unknown[];
}

interface PlanSummary {
  plan: string;
  medianMs: number;
  sharedHit: number;
  sharedRead: number;
  rows: number;
}

async function captureCatalogQueries(url: string): Promise<CapturedQuery[]> {
  // A client with query logging, so we EXPLAIN exactly the SQL the repository sends.
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
    log: [{ emit: "event", level: "query" }],
  });
  const seen: { sql: string; params: unknown[] }[] = [];
  prisma.$on("query", (event) => seen.push({ sql: event.query, params: JSON.parse(event.params) as unknown[] }));
  const last = () => seen.filter((q) => q.sql.includes('FROM "public"."Product"')).at(-1)!;

  try {
    const repository = createPrismaProductRepository(() => prisma);
    await repository.getProducts(CRITERIA);
    const byName = last();
    await repository.getProducts({ ...CRITERIA, sort: "newest" });
    const byDate = last();
    // A page of 24 - the shape a paginated catalog (a later lab) would send.
    const gpu = await prisma.category.findUniqueOrThrow({ where: { code: "gpu" }, select: { id: true } });
    await prisma.product.findMany({ where: productWhere(CRITERIA.stock, gpu.id), orderBy: productOrderBy("name"), take: 24 });
    const page = last();
    return [
      { label: "type=gpu&stock=available&sort=name (whole category)", ...byName },
      { label: "type=gpu&stock=available&sort=newest (whole category)", ...byDate },
      { label: "same filter, sort=name, first page of 24", ...page },
    ];
  } finally {
    await prisma.$disconnect();
  }
}

async function generateData(client: Client): Promise<void> {
  await client.query(`INSERT INTO "Category" (code, name) VALUES
    ('cpu', 'Procesor'), ('gpu', 'Karta graficzna'), ('ram', 'Pamięć RAM'), ('disk', 'Dysk')`);
  await client.query("SELECT setseed(0.42)"); // deterministic random() for a reproducible data set
  await client.query(
    `INSERT INTO "Product" (id, code, name, "nameSortKey", description, price, amount, date, image, "categoryId")
     SELECT g,
            'P' || lpad(g::text, 9, '0'),
            'Produkt ' || md5(g::text),
            'produkt ' || md5(g::text),
            'Opis produktu testowego',
            (random() * 500000)::int,
            CASE WHEN random() < 0.2 THEN 0 ELSE 1 + (random() * 80)::int END,
            timestamptz '2024-01-01 00:00:00+00' + random() * interval '1000 days',
            '/images/products/gpu.webp',
            (SELECT id FROM "Category" ORDER BY id OFFSET (g % 4) LIMIT 1)
     FROM generate_series(1, $1::int) AS g`,
    [ROWS],
  );
  await client.query(`ANALYZE "Product"`);
  await client.query(`ANALYZE "Category"`);
}

async function explain(client: Client, query: CapturedQuery): Promise<PlanSummary> {
  const times: number[] = [];
  let last: { Plan: Record<string, unknown>; "Execution Time": number } | undefined;
  for (let run = 0; run < RUNS; run++) {
    const result = await client.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${query.sql}`, query.params);
    last = result.rows[0]["QUERY PLAN"][0];
    times.push(last!["Execution Time"]);
  }
  const text = await client.query(`EXPLAIN (ANALYZE, BUFFERS) ${query.sql}`, query.params);
  times.sort((a, b) => a - b);
  const plan = last!.Plan;
  return {
    plan: text.rows.map((row) => row["QUERY PLAN"] as string).join("\n"),
    medianMs: times[Math.floor(times.length / 2)],
    sharedHit: Number(plan["Shared Hit Blocks"] ?? 0),
    sharedRead: Number(plan["Shared Read Blocks"] ?? 0),
    rows: Number(plan["Actual Rows"] ?? 0),
  };
}

async function insertCostMs(client: Client, rows: number): Promise<number> {
  // Insert extra rows inside a transaction that is rolled back - measures index maintenance cost.
  await client.query("BEGIN");
  const start = performance.now();
  await client.query(
    `INSERT INTO "Product" (id, code, name, "nameSortKey", description, price, amount, date, image, "categoryId")
     SELECT 1000000 + g, 'Q' || lpad(g::text, 9, '0'), 'X ' || g, 'x ' || g, 'd', 1, 1,
            timestamptz '2025-01-01 00:00:00+00', '/images/products/gpu.webp', 1 + (g % 4)
     FROM generate_series(1, $1::int) AS g`,
    [rows],
  );
  const elapsed = performance.now() - start;
  await client.query("ROLLBACK");
  return elapsed;
}

async function indexSizes(client: Client): Promise<string> {
  const result = await client.query(
    `SELECT indexrelname AS index, pg_size_pretty(pg_relation_size(indexrelid)) AS size
     FROM pg_stat_user_indexes WHERE relname = 'Product' ORDER BY indexrelname`,
  );
  return result.rows.map((row) => `    ${row.index}: ${row.size}`).join("\n");
}

function report(title: string, results: { query: CapturedQuery; summary: PlanSummary }[]): void {
  console.log(`\n=== ${title} ===`);
  for (const { query, summary } of results) {
    console.log(`\n--- ${query.label}`);
    console.log(`    rows ${summary.rows}, median ${summary.medianMs.toFixed(2)} ms over ${RUNS} runs, buffers hit ${summary.sharedHit} read ${summary.sharedRead}`);
    console.log(summary.plan.split("\n").map((line) => `    | ${line}`).join("\n"));
  }
}

async function main(): Promise<void> {
  const url = withDatabaseName(requireEnvUrl("TEST_DATABASE_URL"), "computer_shop_bench_test");
  console.log(`Rebuilding computer_shop_bench_test from migrations and generating ${ROWS} products...`);
  await recreateFromMigrations(url);

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await generateData(client);
    const queries = await captureCatalogQueries(url);
    console.log("\nSQL sent by the repository (name sort):\n" + queries[0].sql + "\nparams: " + JSON.stringify(queries[0].params));

    const before = [];
    for (const query of queries) before.push({ query, summary: await explain(client, query) });
    const insertBefore = await insertCostMs(client, 20_000);
    report("BEFORE: only the FK index Product_categoryId_idx", before);
    console.log(`\n  index sizes:\n${await indexSizes(client)}`);

    await client.query(`CREATE INDEX "bench_category_name" ON "Product" ("categoryId", "nameSortKey", "id")`);
    await client.query(`CREATE INDEX "bench_category_date" ON "Product" ("categoryId", "date" DESC, "id")`);
    await client.query(`ANALYZE "Product"`);

    const after = [];
    for (const query of queries) after.push({ query, summary: await explain(client, query) });
    const insertAfter = await insertCostMs(client, 20_000);
    report("AFTER: + (categoryId, nameSortKey, id) and (categoryId, date DESC, id)", after);
    console.log(`\n  index sizes:\n${await indexSizes(client)}`);

    console.log("\n=== SUMMARY ===");
    for (let i = 0; i < queries.length; i++) {
      console.log(
        `  ${queries[i].label}: ${before[i].summary.medianMs.toFixed(2)} ms -> ${after[i].summary.medianMs.toFixed(2)} ms`,
      );
    }
    console.log(`  INSERT 20000 rows (rolled back): ${insertBefore.toFixed(0)} ms -> ${insertAfter.toFixed(0)} ms`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error("Benchmark failed:", error);
  process.exitCode = 1;
});
