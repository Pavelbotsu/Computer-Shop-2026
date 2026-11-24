// Scenario "Migrations on an empty database": global-setup.ts dropped the schema and ran
// `prisma migrate deploy`. Everything below must therefore come from the migration history alone.
import { readdirSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { createTestClient } from "./test-database";

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe("schema recreated from migrations only", () => {
  it("applied every committed migration exactly once", async () => {
    const folders = readdirSync("prisma/migrations", { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    const applied = await prisma.$queryRaw<{ migration_name: string }[]>`
      select migration_name from "_prisma_migrations" where finished_at is not null order by migration_name`;
    expect(applied.map((row) => row.migration_name)).toEqual(folders);
  });

  it("has every CHECK, UNIQUE and FOREIGN KEY constraint of the catalog", async () => {
    const rows = await prisma.$queryRaw<{ conname: string }[]>`
      select conname::text as conname from pg_constraint
      where conrelid in ('"Product"'::regclass, '"Category"'::regclass)`;
    const names = rows.map((row) => row.conname);
    expect(names).toEqual(
      expect.arrayContaining([
        "product_id_positive",
        "product_price_nonnegative",
        "product_amount_nonnegative",
        "product_code_format",
        "product_name_not_blank",
        "category_code_known",
        "category_name_not_blank",
        "Product_categoryId_fkey",
      ]),
    );
    const fk = await prisma.$queryRaw<{ def: string }[]>`
      select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'Product_categoryId_fkey'`;
    expect(fk[0].def).toContain("ON DELETE RESTRICT");

    const uniqueIndexes = await prisma.$queryRaw<{ indexname: string }[]>`
      select indexname from pg_indexes where tablename in ('Product', 'Category') and indexdef like 'CREATE UNIQUE%'`;
    expect(uniqueIndexes.map((row) => row.indexname)).toEqual(
      expect.arrayContaining(["Product_code_key", "Category_code_key"]),
    );
  });

  it('stores nameSortKey with collation "C" and date as timestamptz(3)', async () => {
    const columns = await prisma.$queryRaw<{ column_name: string; collation_name: string | null; datetime_precision: number | null; data_type: string }[]>`
      select column_name, collation_name, datetime_precision, data_type
      from information_schema.columns
      where table_name = 'Product' and column_name in ('nameSortKey', 'date')
      order by column_name`;
    expect(columns).toEqual([
      { column_name: "date", collation_name: null, datetime_precision: 3, data_type: "timestamp with time zone" },
      { column_name: "nameSortKey", collation_name: "C", datetime_precision: null, data_type: "text" },
    ]);
  });
});
