import type { Product, ProductCriteria } from "./types";

/**
 * Shared name key: NFC → lower case → NFC.
 * Polish letters stay in the key; letter case does not decide the order.
 * In Lab 08 the same value is stored as nameSortKey (COLLATE "C").
 */
export function nameSortKey(name: string): string {
  return name.normalize("NFC").toLowerCase().normalize("NFC");
}

function matches(product: Product, criteria: ProductCriteria): boolean {
  if (criteria.type !== undefined && product.type !== criteria.type) return false;
  switch (criteria.stock ?? "all") {
    case "available":
      return product.amount > 0;
    case "unavailable":
      return product.amount === 0;
    default:
      return true;
  }
}

/**
 * Filters and sorts without mutating the input (a new array is returned).
 * - name:   UTF-8 bytes of nameSortKey compared with Buffer.compare, ascending
 * - newest: real time descending
 * Ties are always resolved by id ascending.
 */
export function queryProducts(products: readonly Product[], criteria: ProductCriteria = {}): Product[] {
  const selected = products.filter((product) => matches(product, criteria));

  if ((criteria.sort ?? "name") === "newest") {
    return selected
      .map((product) => ({ product, time: Date.parse(product.date) }))
      .sort((a, b) => b.time - a.time || a.product.id - b.product.id)
      .map(({ product }) => product);
  }

  // Technical byte order of UTF-8 — independent of system collation rules.
  return selected
    .map((product) => ({ product, key: Buffer.from(nameSortKey(product.name), "utf8") }))
    .sort((a, b) => Buffer.compare(a.key, b.key) || a.product.id - b.product.id)
    .map(({ product }) => product);
}
