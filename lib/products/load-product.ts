import "server-only";

import { cache } from "react";
import { parseProductId } from "./product-id";
import { productRepository } from "./repository";
import type { Product } from "./types";

/**
 * Product for a raw route value of [id], shared by the details page, its generateMetadata,
 * the full image page and the image modal. React cache() dedupes the read within one request.
 *   null  → invalid format/range or unknown id (callers use notFound()),
 *   throw → repository failure (never turned into null; error.tsx handles it).
 */
export const loadProduct = cache(async (rawId: string): Promise<Product | null> => {
  const id = parseProductId(rawId);
  if (id === null) return null;
  return productRepository.getProductById(id);
});
