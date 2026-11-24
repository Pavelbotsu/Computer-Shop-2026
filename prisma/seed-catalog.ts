// Idempotent import of the demo catalog. Shared by prisma/seed.ts and the integration tests.
import type { PrismaClient } from "@/lib/generated/prisma/client";
import { productWriteData } from "@/lib/products/persistence";
import { PRODUCT_TYPE_LABELS, PRODUCT_TYPES, type Product } from "@/lib/products/types";

export interface SeedSummary {
  categories: number;
  products: number;
}

/**
 * Writes the four categories and the given (already validated) products in ONE transaction.
 *
 * What the seed owns and updates:
 *   - categories, keyed by their stable `code` (name is refreshed),
 *   - products, keyed by their stable `id`: every column is reset to the values of the source
 *     file, including `amount` - re-running the seed restores the demo catalog.
 * What it never does: delete rows. Products that are not in the file stay untouched.
 *
 * Any failure (constraint violation, duplicate code under another id, lost connection) rolls the
 * whole import back, so the catalog is never left half-imported.
 */
export async function seedCatalog(prisma: PrismaClient, products: readonly Product[]): Promise<SeedSummary> {
  await prisma.$transaction(
    async (tx) => {
      const categoryIds = new Map<string, number>();
      for (const code of PRODUCT_TYPES) {
        const category = await tx.category.upsert({
          where: { code },
          create: { code, name: PRODUCT_TYPE_LABELS[code] },
          update: { name: PRODUCT_TYPE_LABELS[code] },
          select: { id: true },
        });
        categoryIds.set(code, category.id);
      }

      for (const product of products) {
        const data = productWriteData(product, categoryIds.get(product.type)!);
        await tx.product.upsert({
          where: { id: product.id },
          create: { id: product.id, ...data },
          update: data,
        });
      }
    },
    // 104 sequential upserts; the default 5 s interactive-transaction timeout is too tight on a cold container.
    { timeout: 60_000, maxWait: 10_000 },
  );

  return { categories: PRODUCT_TYPES.length, products: products.length };
}
