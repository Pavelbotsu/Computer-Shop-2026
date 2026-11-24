// Scenario "Catalog and details": the PostgreSQL adapter must return exactly what the in-memory
// reference adapter (Lab 06 rules, Buffer.compare) returns - same products, same order.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "@/lib/prisma/create-client";
import { createProductRepository } from "@/lib/products/create-repository";
import { createPrismaProductRepository } from "@/lib/products/prisma-repository";
import {
  PRODUCT_SORTS,
  PRODUCT_TYPES,
  STOCK_FILTERS,
  type Product,
  type ProductCriteria,
} from "@/lib/products/types";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog } from "@/prisma/seed-catalog";
import { NAME_FIXTURE, NAME_FIXTURE_EXPECTED, product } from "../fixtures";
import { createTestClient, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const database = createPrismaProductRepository(() => prisma);
const ids = (list: readonly Product[]) => list.map((p) => p.id);

afterAll(() => prisma.$disconnect());

describe("project data set: PostgreSQL adapter == in-memory adapter", () => {
  const products = validateProducts(JSON.parse(readFileSync("data/products.json", "utf8")));
  const memory = createProductRepository(async () => products);

  beforeAll(async () => {
    await truncateCatalog(prisma);
    await seedCatalog(prisma, products);
  });

  const combinations: ProductCriteria[] = [];
  for (const type of [undefined, ...PRODUCT_TYPES]) {
    for (const stock of STOCK_FILTERS) {
      for (const sort of PRODUCT_SORTS) combinations.push({ type, stock, sort });
    }
  }

  it.each(combinations)("same products in the same order for %o", async (criteria) => {
    const criteriaCopy = structuredClone(criteria);
    const fromDb = await database.getProducts(criteria);
    expect(fromDb).toEqual(await memory.getProducts(criteria)); // whole domain objects, not only ids
    expect(criteria).toEqual(criteriaCopy); // input not mutated
  });

  it("combines filters and returns [] for a valid query without results", async () => {
    const gpus = await database.getProducts({ type: "gpu", stock: "available", sort: "newest" });
    expect(gpus.length).toBeGreaterThan(0);
    expect(gpus.every((p) => p.type === "gpu" && p.amount > 0)).toBe(true);
    expect(await database.getProducts({ type: "cpu", stock: "unavailable" })).toEqual([]);
  });

  it("returns the domain model: type, integer grosze, ISO date with milliseconds", async () => {
    const fromDb = await database.getProductById(1);
    expect(fromDb).toEqual(products[0]);
    expect(fromDb?.date).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(Object.keys(fromDb ?? {})).not.toContain("nameSortKey");
  });

  it("returns a zero-stock product normally", async () => {
    const zero = products.find((p) => p.amount === 0)!;
    expect(await database.getProductById(zero.id)).toEqual(zero);
  });

  it.each([999, 0, -1, 2147483648, Number.MAX_SAFE_INTEGER + 1, 1.5, Number.NaN])(
    "returns null for unknown or invalid id %s (no ORM error)",
    async (id) => {
      expect(await database.getProductById(id)).toBeNull();
    },
  );

  it("counts products per category in the database", async () => {
    expect(await database.countProductsByType()).toEqual(await memory.countProductsByType());
  });
});

describe("Lab 06 name fixture: COLLATE \"C\" == Buffer.compare", () => {
  beforeAll(async () => {
    await truncateCatalog(prisma);
    // Polish letters, letter case, ties and two Unicode spellings of "Ą" (NFC and NFD).
    await seedCatalog(
      prisma,
      NAME_FIXTURE.map(({ id, name }) => product({ id, name, code: `NAME${String(id).padStart(6, "0")}` })),
    );
  });

  it("orders by name exactly like the in-memory rule", async () => {
    expect(ids(await database.getProducts({ sort: "name" }))).toEqual(NAME_FIXTURE_EXPECTED);
  });

  it("does not depend on the database's default collation", async () => {
    // Under a linguistic collation (e.g. pl-PL-x-icu) "ł" would sort next to "l"; "C" keeps byte order.
    const [{ collation }] = await prisma.$queryRaw<{ collation: string }[]>`
      select collation_name as collation from information_schema.columns
      where table_name = 'Product' and column_name = 'nameSortKey'`;
    expect(collation).toBe("C");
  });

  it("breaks date ties by id for newest", async () => {
    // product() gives every fixture row the same date -> pure id order.
    expect(ids(await database.getProducts({ sort: "newest" }))).toEqual([...NAME_FIXTURE_EXPECTED].sort((a, b) => a - b));
  });
});

describe("database unavailable", () => {
  // Nothing listens on port 1: every call must REJECT - never [] or null.
  const offline = createPrismaClient("postgresql://shop:secret@127.0.0.1:1/computer_shop_test");
  const repository = createPrismaProductRepository(() => offline);
  afterAll(() => offline.$disconnect());

  it("rejects instead of returning an empty catalog", async () => {
    await expect(repository.getProducts({})).rejects.toThrow();
  });

  it("rejects instead of pretending a product does not exist", async () => {
    await expect(repository.getProductById(1)).rejects.toThrow();
  });

  it("rejects the category counts too", async () => {
    await expect(repository.countProductsByType()).rejects.toThrow();
  });
});
