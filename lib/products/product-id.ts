import { INT32_MAX } from "./types";

// Decimal digits only, no sign, no leading zeros ("0", "01", "+1", "-1", "1.0", "1e3" are rejected).
const ID_PATTERN = /^[1-9][0-9]*$/;

/**
 * True for a valid product id: a safe integer in 1..2147483647 (PostgreSQL INTEGER range).
 * Repositories check this before querying, so an out-of-range number never reaches the
 * database driver (it would fail as an int4 overflow instead of meaning "no such product").
 */
export function isProductId(id: number): boolean {
  return Number.isSafeInteger(id) && id >= 1 && id <= INT32_MAX;
}

/**
 * Validates the whole route value of /product-list/[id] before the repository is called.
 * Returns the id (1..2147483647) or null for any invalid text.
 * parseInt() alone is not enough: parseInt("12abc") === 12.
 */
export function parseProductId(raw: string): number | null {
  if (!ID_PATTERN.test(raw)) return null;
  const id = Number(raw);
  return isProductId(id) ? id : null;
}
