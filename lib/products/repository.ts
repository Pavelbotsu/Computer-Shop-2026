import "server-only";

import { getDb } from "@/lib/db";
import { createPrismaProductRepository } from "./prisma-repository";
import type { ProductRepository } from "./types";

// Loading experiment (Lab 06): optional artificial latency in ms, e.g. PRODUCT_REPOSITORY_DELAY_MS=1500.
// Default 0 - no delay, no wrapper.
const DELAY_MS = Math.max(0, Number(process.env.PRODUCT_REPOSITORY_DELAY_MS) || 0);

function withDelay(repository: ProductRepository, ms: number): ProductRepository {
  const wait = () => new Promise<void>((resolve) => setTimeout(resolve, ms));
  return {
    getProducts: async (criteria) => (await wait(), repository.getProducts(criteria)),
    getProductById: async (id) => (await wait(), repository.getProductById(id)),
    countProductsByType: async () => (await wait(), repository.countProductsByType()),
  };
}

const database = createPrismaProductRepository(getDb);

/**
 * Server-side product repository backed by PostgreSQL (Lab 08). data/products.json is only the
 * seed/test source now. There is deliberately no fallback to the file: if the database is down,
 * every call rejects and the page's error boundary handles it.
 */
export const productRepository: ProductRepository = DELAY_MS > 0 ? withDelay(database, DELAY_MS) : database;
