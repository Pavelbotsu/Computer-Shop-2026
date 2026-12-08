import { parseProductId } from "./product-id";
import { PRODUCT_TYPES, type ProductType } from "./types";

/** Meaning of the path segments of /catalog/[[...slug]]. */
export type CatalogPath =
  | { kind: "root" }
  | { kind: "category"; type: ProductType }
  | { kind: "product"; type: ProductType; id: number };

/**
 * Validates the segment array of the optional catch-all route:
 *   undefined / []    → /catalog               (root, list of categories)
 *   ["gpu"]           → /catalog/gpu           (category)
 *   ["gpu", "42"]     → /catalog/gpu/42        (product in category)
 * Anything else (unknown category, invalid id, 3+ segments) → null (→ notFound()).
 * Whether product 42 really is a gpu is checked after the repository read.
 */
export function parseCatalogPath(slug: string[] | undefined): CatalogPath | null {
  const parts = slug ?? [];
  if (parts.length === 0) return { kind: "root" };
  if (parts.length > 2) return null;

  const [rawType, rawId] = parts;
  if (!(PRODUCT_TYPES as readonly string[]).includes(rawType)) return null;
  const type = rawType as ProductType;
  if (rawId === undefined) return { kind: "category", type };

  const id = parseProductId(rawId);
  return id === null ? null : { kind: "product", type, id };
}
