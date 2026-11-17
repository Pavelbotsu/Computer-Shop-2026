import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createProductRepository } from "@/lib/products/create-repository";
import { FEATURED_COUNT, getFeaturedProducts } from "@/lib/products/featured";
import { validateProducts } from "@/lib/products/validation";
import { product } from "./fixtures";

describe("getFeaturedProducts", () => {
  it("returns the newest available products, ties by id, without mutating input", async () => {
    const data = Object.freeze([
      product({ id: 1, date: "2026-01-01T00:00:00.000Z" }),
      product({ id: 2, date: "2026-05-01T00:00:00.000Z", amount: 0 }), // newest but unavailable
      product({ id: 3, date: "2026-03-01T00:00:00.000Z" }),
      product({ id: 4, date: "2026-03-01T00:00:00.000Z" }),
      product({ id: 5, date: "2025-01-01T00:00:00.000Z" }),
    ]);
    const before = JSON.stringify(data);
    const featured = await getFeaturedProducts(createProductRepository(async () => data));
    expect(featured.map((p) => p.id)).toEqual([3, 4, 1]);
    expect(JSON.stringify(data)).toBe(before);
  });

  it("returns fewer items when fewer products are available", async () => {
    const featured = await getFeaturedProducts(createProductRepository(async () => [product({ id: 9 })]));
    expect(featured.map((p) => p.id)).toEqual([9]);
  });

  it("is deterministic for the project data set", async () => {
    const data = validateProducts(JSON.parse(readFileSync("data/products.json", "utf8")));
    const repo = createProductRepository(async () => data);
    const first = (await getFeaturedProducts(repo)).map((p) => p.id);
    const second = (await getFeaturedProducts(repo)).map((p) => p.id);
    expect(first).toHaveLength(FEATURED_COUNT);
    expect(second).toEqual(first);
  });
});
