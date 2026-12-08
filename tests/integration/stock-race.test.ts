// Extension "concurrent writes": atomic reservation of the last units under real concurrency.
// Two Prisma clients = two connection pools = genuinely concurrent PostgreSQL sessions.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPrismaClient } from "@/lib/prisma/create-client";
import { reserveStock, StockUpdateError } from "@/lib/products/stock";
import { createTestClient, testDatabaseUrl, truncateCatalog } from "./test-database";

const PRODUCT_ID = 1;
const buyerA = createTestClient();
const buyerB = createPrismaClient(testDatabaseUrl());

async function stock(): Promise<number> {
  return (await buyerA.product.findUniqueOrThrow({ where: { id: PRODUCT_ID }, select: { amount: true } })).amount;
}

async function setStock(amount: number): Promise<void> {
  await buyerA.product.update({ where: { id: PRODUCT_ID }, data: { amount } });
}

beforeAll(async () => {
  await truncateCatalog(buyerA);
  const category = await buyerA.category.create({ data: { code: "gpu", name: "Karta graficzna" } });
  await buyerA.product.create({
    data: {
      id: PRODUCT_ID,
      code: "RACE000001",
      name: "Ostatnia sztuka",
      nameSortKey: "ostatnia sztuka",
      description: "Produkt do testu współbieżności",
      price: 199_999,
      amount: 1,
      date: new Date("2026-11-01T00:00:00.000Z"),
      image: "/images/products/gpu.webp",
      categoryId: category.id,
    },
  });
});
beforeEach(() => setStock(1));
afterAll(() => Promise.all([buyerA.$disconnect(), buyerB.$disconnect()]));

describe("reserveStock", () => {
  it("lets exactly one of two concurrent buyers take the last unit (repeated 25 times)", async () => {
    for (let trial = 0; trial < 25; trial++) {
      await setStock(1);
      const results = await Promise.all([reserveStock(buyerA, PRODUCT_ID, 1), reserveStock(buyerB, PRODUCT_ID, 1)]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect(await stock()).toBe(0);
    }
  });

  it("sells exactly the available units to a crowd of buyers", async () => {
    await setStock(5);
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => reserveStock(i % 2 === 0 ? buyerA : buyerB, PRODUCT_ID, 1)),
    );
    expect(results.filter(Boolean)).toHaveLength(5);
    expect(await stock()).toBe(0);
  });

  it("refuses a quantity larger than the stock and leaves it unchanged", async () => {
    await setStock(2);
    expect(await reserveStock(buyerA, PRODUCT_ID, 3)).toBe(false);
    expect(await stock()).toBe(2);
    expect(await reserveStock(buyerA, PRODUCT_ID, 2)).toBe(true);
    expect(await stock()).toBe(0);
  });

  it("returns false for an unknown product and rejects invalid input before any query", async () => {
    expect(await reserveStock(buyerA, 999, 1)).toBe(false);
    await expect(reserveStock(buyerA, PRODUCT_ID, 0)).rejects.toBeInstanceOf(StockUpdateError);
    await expect(reserveStock(buyerA, 0, 1)).rejects.toBeInstanceOf(StockUpdateError);
  });
});
