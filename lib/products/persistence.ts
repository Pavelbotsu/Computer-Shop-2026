// Mapping between the domain Product (Lab 06 contract) and the database row (Lab 08).
// Pure functions, no `server-only`: used by the repository, the seed, scripts and tests.
import type { Prisma } from "@/lib/generated/prisma/client";
import { nameSortKey } from "./query";
import { PRODUCT_TYPES, type Product, type ProductType } from "./types";

/** Row shape the repository reads: product columns + the category code. */
export type ProductRow = Prisma.ProductGetPayload<{ include: { category: { select: { code: true } } } }>;

/** Prisma `include` that yields a ProductRow. */
export const PRODUCT_ROW_INCLUDE = { category: { select: { code: true } } } as const;

function toProductType(code: string): ProductType {
  if (!(PRODUCT_TYPES as readonly string[]).includes(code)) {
    // The CHECK constraint "category_code_known" prevents this; fail loudly if it was bypassed.
    throw new Error(`Unknown category code in the database: "${code}"`);
  }
  return code as ProductType;
}

/**
 * Database row -> domain Product, exactly the Lab 06 contract the views use:
 * category as `type`, integer grosze, date as ISO string with milliseconds.
 * `nameSortKey` and `categoryId` stay repository details.
 */
export function productFromRow(row: ProductRow): Product {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    type: toProductType(row.category.code),
    price: row.price,
    amount: row.amount,
    description: row.description,
    date: row.date.toISOString(),
    image: row.image,
  };
}

/**
 * Domain Product -> column values. The only place that writes `name`, so `nameSortKey` is always
 * recomputed in the same operation with the shared Lab 06 rule (never a separate sort rule).
 */
export function productWriteData(
  product: Product,
  categoryId: number,
): Omit<Prisma.ProductUncheckedCreateInput, "id"> {
  return {
    code: product.code,
    name: product.name,
    nameSortKey: nameSortKey(product.name),
    description: product.description,
    price: product.price,
    amount: product.amount,
    date: new Date(product.date),
    image: product.image,
    categoryId,
  };
}
