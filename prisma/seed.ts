// Seed entry point: `npx --no-install prisma db seed` (configured in prisma.config.ts).
// Runs outside Next.js, so it loads .env itself and creates - and always closes - its own client.
// It must not import modules guarded by `server-only` (lib/db.ts, lib/products/repository.ts).
import "dotenv/config";

import { readFile } from "node:fs/promises";
import { createPrismaClient, requireEnvUrl } from "@/lib/prisma/create-client";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog } from "./seed-catalog";
import { seedDemoAccount, seedDemoOrders } from "./seed-demo";

const SOURCE = new URL("../data/products.json", import.meta.url);

// `prisma db seed -- --catalog-only` (Lab 10, remote databases): categories and products only - no
// fictional demo users or orders in a shared/production database. Never deletes users or sessions.
const CATALOG_ONLY = process.argv.includes("--catalog-only");

async function main(): Promise<void> {
  // Validate the WHOLE file before opening a transaction: the transaction guarantees atomicity,
  // not correctness - it would happily commit 100 well-typed but wrong rows.
  const products = validateProducts(JSON.parse(await readFile(SOURCE, "utf8")));

  const prisma = createPrismaClient(requireEnvUrl("DATABASE_URL"));
  try {
    const summary = await seedCatalog(prisma, products);
    // Separate transaction: the demo account depends on the catalog, the catalog not on it.
    let newOrders = 0;
    if (!CATALOG_ONLY) {
      await seedDemoAccount(prisma);
      newOrders = await seedDemoOrders(prisma);
    }
    const [categories, productsInDb] = await Promise.all([prisma.category.count(), prisma.product.count()]);
    console.log(
      `Seeded ${summary.categories} categories and ${summary.products} products ` +
        `(database now holds ${categories} categories, ${productsInDb} products; ${CATALOG_ONLY ? "catalog only, demo data skipped" : `${newOrders} new demo orders`}).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error);
  process.exitCode = 1;
});
