import { describe, expect, it } from "vitest";
import { createProductRepository } from "@/lib/products/create-repository";
import { nameSortKey, queryProducts } from "@/lib/products/query";
import type { Product } from "@/lib/products/types";
import { NAME_FIXTURE, NAME_FIXTURE_EXPECTED, product } from "./fixtures";

const ids = (list: readonly Product[]) => list.map((p) => p.id);

describe("nameSortKey", () => {
  it("lower-cases, keeps Polish letters and unifies Unicode forms", () => {
    expect(nameSortKey("ŁĄCZNIK")).toBe("łącznik");
    expect(nameSortKey("Ą")).toBe(nameSortKey("Ą"));
    expect(nameSortKey("Ą")).toBe("ą");
  });
});

describe("sort by name", () => {
  const fixture = NAME_FIXTURE.map(({ id, name }) => product({ id, name }));

  it("orders the compatibility fixture by UTF-8 bytes, ties by id", () => {
    expect(ids(queryProducts(fixture, { sort: "name" }))).toEqual(NAME_FIXTURE_EXPECTED);
  });

  it("orders the instruction pairs without the Ą entries", () => {
    const basic = fixture.filter((p) => p.id <= 6);
    expect(ids(queryProducts(basic, { sort: "name" }))).toEqual([1, 2, 5, 3, 4, 6]);
  });

  it("is the default sort", () => {
    expect(ids(queryProducts(fixture))).toEqual(NAME_FIXTURE_EXPECTED);
  });

  it("does not mutate the input fixture", () => {
    const frozen = Object.freeze(fixture.map((p) => Object.freeze({ ...p })));
    const before = JSON.stringify(frozen);
    const result = queryProducts(frozen, { sort: "name" });
    expect(JSON.stringify(frozen)).toBe(before);
    expect(result).not.toBe(frozen);
  });

  it("keeps the original name for display", () => {
    const [first] = queryProducts([product({ id: 1, name: "ŁĄCZNIK" })], { sort: "name" });
    expect(first.name).toBe("ŁĄCZNIK");
  });
});

describe("sort by newest", () => {
  const list = [
    product({ id: 4, date: "2025-03-01T00:00:00.000Z" }),
    product({ id: 3, date: "2026-10-01T10:00:00.000Z" }),
    product({ id: 1, date: "2024-01-01T12:00:00.000Z" }),
    product({ id: 2, date: "2026-10-01T10:00:00.000Z" }),
    product({ id: 5, date: "0001-01-01T00:00:00.000Z" }),
  ];

  it("orders by time descending, ties by id ascending", () => {
    expect(ids(queryProducts(list, { sort: "newest" }))).toEqual([2, 3, 4, 1, 5]);
  });

  it("does not mutate the input", () => {
    const before = ids(list);
    queryProducts(list, { sort: "newest" });
    expect(ids(list)).toEqual(before);
  });
});

describe("filters", () => {
  const list = [
    product({ id: 1, type: "cpu", amount: 0 }),
    product({ id: 2, type: "gpu", amount: 4 }),
    product({ id: 3, type: "cpu", amount: 9 }),
    product({ id: 4, type: "ram", amount: 0 }),
  ];

  it("returns only available products", () => {
    expect(ids(queryProducts(list, { stock: "available" }))).toEqual([2, 3]);
  });

  it("returns only unavailable products", () => {
    expect(ids(queryProducts(list, { stock: "unavailable" }))).toEqual([1, 4]);
  });

  it("returns everything for stock=all", () => {
    expect(ids(queryProducts(list, { stock: "all" }))).toEqual([1, 2, 3, 4]);
  });

  it("filters by category and combines filters", () => {
    expect(ids(queryProducts(list, { type: "cpu" }))).toEqual([1, 3]);
    expect(ids(queryProducts(list, { type: "cpu", stock: "available" }))).toEqual([3]);
  });

  it("returns [] when nothing matches", () => {
    expect(queryProducts(list, { type: "disk" })).toEqual([]);
    expect(queryProducts([], {})).toEqual([]);
  });
});

describe("createProductRepository", () => {
  const data = [product({ id: 10 }), product({ id: 20, type: "gpu" })];
  const repo = createProductRepository(async () => data);

  it("finds a product by id", async () => {
    expect((await repo.getProductById(20))?.id).toBe(20);
  });

  it("returns null for an unknown id", async () => {
    expect(await repo.getProductById(404)).toBeNull();
    expect(await repo.getProductById(Number.NaN)).toBeNull();
  });

  it("returns [] for a valid query with no results", async () => {
    expect(await repo.getProducts({ type: "disk" })).toEqual([]);
  });

  it("rejects when the source fails instead of returning [] or null", async () => {
    const broken = createProductRepository(async () => {
      throw new Error("source unavailable");
    });
    await expect(broken.getProducts({})).rejects.toThrow("source unavailable");
    await expect(broken.getProductById(1)).rejects.toThrow("source unavailable");
  });
});
