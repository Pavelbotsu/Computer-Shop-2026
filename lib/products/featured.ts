import type { Product, ProductCriteria, ProductRepository } from "./types";

export const FEATURED_COUNT = 3;

/**
 * Deterministic "recommended" rule: the newest products that are in stock.
 * Ties are resolved by id ascending (repository rule), so the same data always
 * gives the same three products.
 */
export const FEATURED_CRITERIA: ProductCriteria = { stock: "available", sort: "newest" };

export async function getFeaturedProducts(repository: ProductRepository): Promise<Product[]> {
  const products = await repository.getProducts(FEATURED_CRITERIA);
  return products.slice(0, FEATURED_COUNT);
}
