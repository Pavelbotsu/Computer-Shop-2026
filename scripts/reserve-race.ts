// Extension "concurrent writes" (Lab 08): two buyers race for the LAST unit of a product.
//   npm run race:reserve [-- <trials>]          default 50 trials
// Works on a separate scratch database (computer_shop_race_test) rebuilt from the migrations.
// Two separate Prisma clients = two separate connections, i.e. two real concurrent sessions.
import "dotenv/config";

import type { PrismaClient } from "@/lib/generated/prisma/client";
import { createPrismaClient, requireEnvUrl } from "@/lib/prisma/create-client";
import { reserveStock } from "@/lib/products/stock";
import { recreateFromMigrations, withDatabaseName } from "./lib/scratch-database";

const TRIALS = Number(process.argv[2] ?? 50);
const PRODUCT_ID = 1;

/**
 * DELIBERATELY WRONG - kept only in this demo script: read the stock, decide in JavaScript, then
 * write an absolute value. Both buyers can read "1" before either writes "0" (lost update).
 * The CHECK (amount >= 0) cannot catch it: the stored value never becomes negative.
 */
async function naiveReserve(prisma: PrismaClient, readBarrier: Promise<void>, arrived: () => void): Promise<boolean> {
  const product = await prisma.product.findUniqueOrThrow({ where: { id: PRODUCT_ID }, select: { amount: true } });
  arrived();
  await readBarrier; // make the unlucky interleaving explicit: both reads happen before any write
  if (product.amount < 1) return false;
  await prisma.product.update({ where: { id: PRODUCT_ID }, data: { amount: product.amount - 1 } });
  return true;
}

async function setStock(prisma: PrismaClient, amount: number): Promise<void> {
  await prisma.product.update({ where: { id: PRODUCT_ID }, data: { amount } });
}

async function stock(prisma: PrismaClient): Promise<number> {
  return (await prisma.product.findUniqueOrThrow({ where: { id: PRODUCT_ID }, select: { amount: true } })).amount;
}

async function main(): Promise<void> {
  const url = withDatabaseName(requireEnvUrl("TEST_DATABASE_URL"), "computer_shop_race_test");
  await recreateFromMigrations(url);

  const buyerA = createPrismaClient(url);
  const buyerB = createPrismaClient(url);
  try {
    const category = await buyerA.category.create({ data: { code: "gpu", name: "Karta graficzna" } });
    await buyerA.product.create({
      data: {
        id: PRODUCT_ID, code: "RACE000001", name: "Ostatnia sztuka", nameSortKey: "ostatnia sztuka",
        description: "Produkt do testu współbieżności", price: 199_999, amount: 1,
        date: new Date("2026-11-01T00:00:00.000Z"), image: "/images/products/gpu.webp", categoryId: category.id,
      },
    });

    // 1) Naive read-then-write.
    await setStock(buyerA, 1);
    let arrivals = 0;
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => (release = resolve));
    const arrived = () => (++arrivals === 2 ? release() : undefined);
    const naive = await Promise.all([naiveReserve(buyerA, barrier, arrived), naiveReserve(buyerB, barrier, arrived)]);
    console.log(`NAIVE  read-then-write: successes ${naive.filter(Boolean).length} of 2, stock left ${await stock(buyerA)} -> oversold by ${naive.filter(Boolean).length - 1}`);

    // 2) Atomic conditional UPDATE, many trials.
    const histogram = new Map<number, number>();
    for (let trial = 0; trial < TRIALS; trial++) {
      await setStock(buyerA, 1);
      const results = await Promise.all([reserveStock(buyerA, PRODUCT_ID, 1), reserveStock(buyerB, PRODUCT_ID, 1)]);
      const successes = results.filter(Boolean).length;
      histogram.set(successes, (histogram.get(successes) ?? 0) + 1);
      if ((await stock(buyerA)) !== 0) throw new Error(`Trial ${trial}: stock is not 0`);
    }
    console.log(`ATOMIC conditional UPDATE: ${TRIALS} races for the last unit -> exactly one winner in ${histogram.get(1) ?? 0}/${TRIALS}; stock always 0, never negative`);

    // 3) Many buyers, a few units.
    await setStock(buyerA, 5);
    const crowd = await Promise.all(
      Array.from({ length: 20 }, (_, i) => reserveStock(i % 2 === 0 ? buyerA : buyerB, PRODUCT_ID, 1)),
    );
    console.log(`ATOMIC 20 buyers, 5 units: ${crowd.filter(Boolean).length} reservations succeeded, stock left ${await stock(buyerA)}`);
  } finally {
    await Promise.all([buyerA.$disconnect(), buyerB.$disconnect()]);
  }
}

main().catch((error: unknown) => {
  console.error("Race demo failed:", error);
  process.exitCode = 1;
});
