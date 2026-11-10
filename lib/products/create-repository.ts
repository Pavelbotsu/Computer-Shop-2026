import { queryProducts } from "./query";
import type { Product, ProductRepository } from "./types";

/**
 * Read-only repository over any asynchronous source of validated products.
 * Source failures reject the promise — they are never turned into [] or null.
 * The repository never calls notFound(); the page decides what to show.
 */
export function createProductRepository(load: () => Promise<readonly Product[]>): ProductRepository {
  return {
    async getProducts(criteria) {
      const products = await load();
      return queryProducts(products, criteria);
    },

    async getProductById(id) {
      const products = await load();
      if (!Number.isSafeInteger(id)) return null;
      return products.find((product) => product.id === id) ?? null;
    },
  };
}
