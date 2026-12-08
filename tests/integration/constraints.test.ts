// Scenario "Writes and constraints": the database itself rejects invalid data, even when the
// application validator is skipped (direct Prisma calls, raw SQL, the script with --skip-validation).
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/lib/generated/prisma/client";
import { setProductAmount, StockUpdateError } from "@/lib/products/stock";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog } from "@/prisma/seed-catalog";
import { createTestClient, databaseRejection, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const products = validateProducts(JSON.parse(readFileSync("data/products.json", "utf8")));
let cpuCategoryId = 0;

/** A valid row; each test breaks exactly one rule. */
function row(overrides: Partial<Prisma.ProductUncheckedCreateInput> = {}): Prisma.ProductUncheckedCreateInput {
  return {
    id: 900,
    code: "VALIDCODE9",
    name: "Produkt testowy",
    nameSortKey: "produkt testowy",
    description: "Opis",
    price: 100,
    amount: 1,
    date: new Date("2026-10-01T10:00:00.000Z"),
    image: "/images/products/cpu.webp",
    categoryId: cpuCategoryId,
    ...overrides,
  };
}

beforeAll(async () => {
  await truncateCatalog(prisma);
  await seedCatalog(prisma, products);
  cpuCategoryId = (await prisma.category.findUniqueOrThrow({ where: { code: "cpu" } })).id;
});
afterAll(() => prisma.$disconnect());

describe("CHECK constraints (validator bypassed)", () => {
  it.each([
    ["negative price", { price: -1 }, "product_price_nonnegative"],
    ["negative amount", { amount: -1 }, "product_amount_nonnegative"],
    ["id 0", { id: 0 }, "product_id_positive"],
    ["negative id", { id: -5 }, "product_id_positive"],
    ["lowercase code", { code: "abcde12345" }, "product_code_format"],
    ["short code", { code: "ABC" }, "product_code_format"],
    ["blank name", { name: "   " }, "product_name_not_blank"],
  ] as const)("rejects %s", async (_label, overrides, constraint) => {
    const rejection = await databaseRejection(prisma.product.create({ data: row(overrides) }));
    expect(rejection.sqlState).toBe("23514");
    expect(rejection.message).toContain(constraint);
  });

  it("rejects a negative stock written by an UPDATE", async () => {
    const rejection = await databaseRejection(prisma.product.update({ where: { id: 1 }, data: { amount: -3 } }));
    expect(rejection.message).toContain("product_amount_nonnegative");
  });

  it("rejects the same through raw SQL (outside Prisma's types)", async () => {
    const rejection = await databaseRejection(prisma.$executeRawUnsafe(`UPDATE "Product" SET "price" = -100 WHERE "id" = 1`));
    expect(rejection.sqlState).toBe("23514");
  });

  it("rejects an unknown category code", async () => {
    const rejection = await databaseRejection(prisma.category.create({ data: { code: "psu", name: "Zasilacz" } }));
    expect(rejection.message).toContain("category_code_known");
  });

  it("keeps INTEGER bounds: 2147483648 does not fit", async () => {
    await expect(prisma.product.create({ data: row({ price: 2147483648 }) })).rejects.toThrow();
  });
});

describe("UNIQUE and FOREIGN KEY", () => {
  it("rejects a duplicate product code", async () => {
    const rejection = await databaseRejection(prisma.product.create({ data: row({ code: products[0].code }) }));
    expect(rejection.sqlState).toBe("23505");
    expect(rejection.message).toContain("Product_code_key");
  });

  it("rejects a product in a non-existent category", async () => {
    const rejection = await databaseRejection(prisma.product.create({ data: row({ categoryId: 999_999 }) }));
    expect(rejection.sqlState).toBe("23503");
  });

  it("blocks deleting a category that still has products (ON DELETE RESTRICT)", async () => {
    const rejection = await databaseRejection(prisma.category.delete({ where: { id: cpuCategoryId } }));
    expect(rejection.sqlState).toBe("23503");
    expect(await prisma.category.count()).toBe(4);
  });
});

describe("setProductAmount (the stock script's write)", () => {
  it("changes exactly one product and the change is persisted", async () => {
    const change = await setProductAmount(prisma, 2, 7);
    expect(change).toEqual({ id: 2, before: products[1].amount, after: 7 });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: 2 } })).amount).toBe(7);
  });

  it("rejects a negative amount before touching the database", async () => {
    await expect(setProductAmount(prisma, 2, -1)).rejects.toBeInstanceOf(StockUpdateError);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: 2 } })).amount).toBe(7);
  });

  it("is still rejected by the database when validation is skipped", async () => {
    const rejection = await databaseRejection(setProductAmount(prisma, 2, -1, { validate: false }));
    expect(rejection.message).toContain("product_amount_nonnegative");
  });

  it("fails and changes nothing for an unknown id", async () => {
    await expect(setProductAmount(prisma, 999, 3)).rejects.toThrow("exactly 1 product");
  });
});
