// Stock writes used by local scripts and integration tests (Lab 08).
// Not exposed through any page, form or API: there is no authorisation yet (that is Lab 09).
import type { PrismaClient } from "@/lib/generated/prisma/client";
import { isProductId } from "./product-id";
import { INT32_MAX } from "./types";

export class StockUpdateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StockUpdateError";
  }
}

export function isValidAmount(amount: number): boolean {
  return Number.isSafeInteger(amount) && amount >= 0 && amount <= INT32_MAX;
}

export interface StockChange {
  id: number;
  before: number;
  after: number;
}

/**
 * Sets `amount` of exactly one existing product. Input is validated first; the database CHECK
 * "product_amount_nonnegative" is the last line of defence (e.g. for `validate: false` in tests).
 * Runs in a transaction and requires exactly one affected row - otherwise nothing is changed.
 */
export async function setProductAmount(
  prisma: PrismaClient,
  id: number,
  amount: number,
  { validate = true }: { validate?: boolean } = {},
): Promise<StockChange> {
  if (validate) {
    if (!isProductId(id)) throw new StockUpdateError(`Invalid product id ${id}: expected an integer 1..${INT32_MAX}.`);
    if (!isValidAmount(amount)) throw new StockUpdateError(`Invalid amount ${amount}: expected an integer 0..${INT32_MAX}.`);
  }

  return prisma.$transaction(async (tx) => {
    const current = await tx.product.findUnique({ where: { id }, select: { amount: true } });
    const { count } = await tx.product.updateMany({ where: { id }, data: { amount } });
    if (count !== 1 || !current) {
      throw new StockUpdateError(`Expected to update exactly 1 product with id ${id}, updated ${count}.`);
    }
    return { id, before: current.amount, after: amount };
  });
}

/**
 * Atomic stock reservation (Lab 08, concurrent-write extension):
 *
 *   UPDATE "Product" SET "amount" = "amount" - $q WHERE "id" = $id AND "amount" >= $q
 *
 * The condition and the decrement are ONE statement. Under READ COMMITTED a concurrent UPDATE of
 * the same row waits for the row lock and then re-evaluates the WHERE clause against the committed
 * row, so when the last unit is gone it matches nothing. No read-then-write window, no retry loop
 * and no stricter isolation level needed. Returns true when the units were reserved, false when
 * the stock was insufficient (or the product does not exist).
 */
export async function reserveStock(prisma: PrismaClient, productId: number, quantity: number): Promise<boolean> {
  if (!isProductId(productId)) throw new StockUpdateError(`Invalid product id ${productId}.`);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > INT32_MAX) {
    throw new StockUpdateError(`Quantity must be a positive integer, got ${quantity}.`);
  }
  const { count } = await prisma.product.updateMany({
    where: { id: productId, amount: { gte: quantity } },
    data: { amount: { decrement: quantity } },
  });
  return count === 1;
}
