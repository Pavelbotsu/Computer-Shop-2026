// Scenario "Seed run twice": 4 categories, 100 products, stable ids and values, no duplicates,
// and a failed import leaves nothing behind.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nameSortKey } from "@/lib/products/query";
import type { Product } from "@/lib/products/types";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog } from "@/prisma/seed-catalog";
import { createTestClient, databaseRejection, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const products = validateProducts(JSON.parse(readFileSync("data/products.json", "utf8")));

/** Every column of every product + its category code, in id order. */
async function snapshot() {
  const rows = await prisma.product.findMany({ orderBy: { id: "asc" }, include: { category: true } });
  return rows.map((row) => ({ ...row, date: row.date.toISOString(), categoryId: undefined, category: row.category.code }));
}

beforeAll(() => truncateCatalog(prisma));
afterAll(() => prisma.$disconnect());

describe("seedCatalog", () => {
  it("imports 4 categories and 100 products with the values of the source file", async () => {
    await seedCatalog(prisma, products);
    expect(await prisma.category.count()).toBe(4);
    expect(await prisma.product.count()).toBe(100);

    const rows = await snapshot();
    expect(rows.map((row) => row.id)).toEqual(products.map((product) => product.id));
    for (const [index, product] of products.entries()) {
      const row = rows[index];
      expect(row).toMatchObject({
        id: product.id,
        code: product.code,
        name: product.name,
        price: product.price,
        amount: product.amount,
        description: product.description,
        date: product.date, // milliseconds survive the round trip (timestamptz(3))
        image: product.image,
        category: product.type,
        nameSortKey: nameSortKey(product.name), // computed by the shared Lab 06 function
      });
    }
  });

  it("is idempotent: a second run gives the same catalog without duplicates", async () => {
    const before = await snapshot();
    const categoriesBefore = await prisma.category.findMany({ orderBy: { id: "asc" } });

    await seedCatalog(prisma, products);

    expect(await prisma.category.count()).toBe(4);
    expect(await prisma.product.count()).toBe(100);
    expect(await prisma.category.findMany({ orderBy: { id: "asc" } })).toEqual(categoriesBefore);
    expect(await snapshot()).toEqual(before);
  });

  it("restores demo values it owns (e.g. a changed stock) on re-run", async () => {
    await prisma.product.update({ where: { id: 1 }, data: { amount: 12345 } });
    await seedCatalog(prisma, products);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: 1 } })).amount).toBe(products[0].amount);
  });

  it("rolls the whole import back when one row fails", async () => {
    const before = await snapshot();
    const brandNew: Product = { ...products[1], id: 500, code: "NEWPRODUC1", name: "Nowy produkt" };
    // Same code as product 1 under a different id -> unique violation in the middle of the import.
    const conflicting: Product = { ...products[2], id: 501, code: products[0].code };

    const rejection = await databaseRejection(seedCatalog(prisma, [brandNew, conflicting]));
    expect(rejection.sqlState).toBe("23505");

    expect(await prisma.product.findUnique({ where: { id: 500 } })).toBeNull(); // written before the failure, rolled back
    expect(await snapshot()).toEqual(before);
  });
});
