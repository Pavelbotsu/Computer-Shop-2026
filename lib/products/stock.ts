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
