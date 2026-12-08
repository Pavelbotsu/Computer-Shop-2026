import { isProductId } from "./product-id";
import { queryProducts } from "./query";
import { PRODUCT_TYPES, type Product, type ProductRepository, type ProductType } from "./types";

/**
 * In-memory adapter of the read contract over any asynchronous source of validated products.
 * Since Lab 08 the application reads PostgreSQL (prisma-repository.ts); this adapter is the
 * reference implementation for unit tests and for comparing result order between adapters.
 * Source failures reject the promise - they are never turned into [] or null.
 */
export function createProductRepository(load: () => Promise<readonly Product[]>): ProductRepository {
  return {
    async getProducts(criteria) {
      const products = await load();
      return queryProducts(products, criteria);
    },

    async getProductById(id) {
      const products = await load();
      if (!isProductId(id)) return null;
      return products.find((product) => product.id === id) ?? null;
    },

    async countProductsByType() {
      const products = await load();
      const counts = Object.fromEntries(PRODUCT_TYPES.map((type) => [type, 0])) as Record<ProductType, number>;
      for (const product of products) counts[product.type] += 1;
      return counts;
    },
  };
}
