// PostgreSQL adapter of the product read contract (Lab 08).
// No `server-only` and no `connection()` here: the same code runs in integration tests and
// scripts. Request-time rendering is the pages' decision (see app/product-list/*).
import type { Prisma, PrismaClient } from "@/lib/generated/prisma/client";
import { PRODUCT_ROW_INCLUDE, productFromRow } from "./persistence";
import { isProductId } from "./product-id";
import { PRODUCT_TYPES, type ProductCriteria, type ProductRepository, type ProductSort, type ProductType } from "./types";

/** WHERE built from already validated, typed criteria - never from the raw URL object. */
export function productWhere(criteria: ProductCriteria): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};
  if (criteria.type !== undefined) where.category = { code: criteria.type };
  if (criteria.stock === "available") where.amount = { gt: 0 };
  if (criteria.stock === "unavailable") where.amount = 0;
  return where;
}

/**
 * ORDER BY identical to the in-memory rule of Lab 06:
 *   name   -> nameSortKey asc (column collation "C" = UTF-8 byte order = Buffer.compare), id asc
 *   newest -> date desc, id asc
 * The id tie-breaker makes the order total, so it is the same in every adapter and on every run.
 */
export function productOrderBy(sort: ProductSort = "name"): Prisma.ProductOrderByWithRelationInput[] {
  return sort === "newest" ? [{ date: "desc" }, { id: "asc" }] : [{ nameSortKey: "asc" }, { id: "asc" }];
}

/**
 * @param db getter instead of an instance, so the application can create its shared client lazily
 *           (lib/db.ts) and tests can inject a client bound to the test database.
 */
export function createPrismaProductRepository(db: () => PrismaClient): ProductRepository {
  return {
    async getProducts(criteria) {
      const rows = await db().product.findMany({
        where: productWhere(criteria),
        orderBy: productOrderBy(criteria.sort),
        include: PRODUCT_ROW_INCLUDE,
      });
      return rows.map(productFromRow);
    },

    async getProductById(id) {
      // Out-of-range or fractional ids cannot exist (CHECK + INTEGER); answer without a query.
      if (!isProductId(id)) return null;
      const row = await db().product.findUnique({ where: { id }, include: PRODUCT_ROW_INCLUDE });
      return row ? productFromRow(row) : null;
    },

    async countProductsByType() {
      const categories = await db().category.findMany({
        select: { code: true, _count: { select: { products: true } } },
      });
      const counts = Object.fromEntries(PRODUCT_TYPES.map((type) => [type, 0])) as Record<ProductType, number>;
      for (const category of categories) {
        if ((PRODUCT_TYPES as readonly string[]).includes(category.code)) {
          counts[category.code as ProductType] = category._count.products;
        }
      }
      return counts;
    },
  };
}
