import { PRODUCT_SORTS, PRODUCT_TYPES, STOCK_FILTERS, type ProductCriteria } from "./types";

export type CriteriaResult = { ok: true; criteria: ProductCriteria } | { ok: false; errors: string[] };

const ALLOWED = ["type", "stock", "sort"] as const;

function oneOf<T extends string>(value: string, allowed: readonly T[]): value is T {
  return (allowed as readonly string[]).includes(value);
}

/**
 * URL query → ProductCriteria for GET /api/products.
 *   type  = cpu | gpu | ram | disk          (optional, default: all categories)
 *   stock = all | available | unavailable   (optional, default: all)
 *   sort  = name | newest                   (optional, default: name)
 * Unknown parameters, repeated parameters and unknown values are errors (→ HTTP 400).
 * Values are case-sensitive.
 */
export function parseProductCriteria(params: URLSearchParams): CriteriaResult {
  const errors: string[] = [];
  const criteria: ProductCriteria = {};

  for (const key of new Set(params.keys())) {
    if (!oneOf(key, ALLOWED)) errors.push(`Unknown parameter "${key}" (allowed: ${ALLOWED.join(", ")}).`);
    else if (params.getAll(key).length > 1) errors.push(`Parameter "${key}" must appear at most once.`);
  }

  const type = params.get("type");
  if (type !== null) {
    if (oneOf(type, PRODUCT_TYPES)) criteria.type = type;
    else errors.push(`Invalid "type": expected one of ${PRODUCT_TYPES.join(", ")}.`);
  }

  const stock = params.get("stock");
  if (stock !== null) {
    if (oneOf(stock, STOCK_FILTERS)) criteria.stock = stock;
    else errors.push(`Invalid "stock": expected one of ${STOCK_FILTERS.join(", ")}.`);
  }

  const sort = params.get("sort");
  if (sort !== null) {
    if (oneOf(sort, PRODUCT_SORTS)) criteria.sort = sort;
    else errors.push(`Invalid "sort": expected one of ${PRODUCT_SORTS.join(", ")}.`);
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, criteria };
}
