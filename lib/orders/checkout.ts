import "server-only";

// Transactional checkout (Lab 09 extension). Called only by the protected layer with the user id
// of the verified session. One transaction:
//   1. read the user's cart (owner = userId),
//   2. for every line, decrement stock conditionally - UPDATE ... WHERE amount >= qty RETURNING the
//      price/name/code of the locked row - and abort everything if any product falls short,
//   3. create the order with that snapshot (grosze, BIGINT totals),
//   4. empty that user's cart.
// A repeated request key returns the existing order instead of creating a second one.
import { Prisma, type PrismaClient } from "@/lib/generated/prisma/client";
import { failure, type CartResult } from "@/lib/cart/cart-types";

const REQUEST_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface PlacedOrder {
  orderId: number;
  number: string;
  replayed: boolean;
}

/** Thrown inside the transaction to roll it back with a controlled, user-facing result. */
class CheckoutAbort extends Error {
  constructor(readonly result: CartResult<never>) {
    super(result.ok ? "" : result.message);
  }
}

function orderNumber(sequence: number, at: Date): string {
  return `ZAM-${at.getUTCFullYear()}-${String(sequence).padStart(6, "0")}`;
}

async function existingOrder(db: PrismaClient, userId: string, requestKey: string): Promise<PlacedOrder | null> {
  const order = await db.order.findUnique({
    where: { userId_requestKey: { userId, requestKey } },
    select: { id: true, number: true },
  });
  return order ? { orderId: order.id, number: order.number, replayed: true } : null;
}

export async function checkoutForUser(db: PrismaClient, userId: string, rawRequestKey: unknown): Promise<CartResult<PlacedOrder>> {
  if (typeof rawRequestKey !== "string" || !REQUEST_KEY.test(rawRequestKey)) {
    return failure("INVALID_INPUT", "Nieprawidłowe żądanie zamówienia. Odśwież stronę koszyka.");
  }
  const requestKey = rawRequestKey.toLowerCase();

  // Fast path for a retry of a request that already succeeded.
  const previous = await existingOrder(db, userId, requestKey);
  if (previous) return { ok: true, value: previous, message: "To zamówienie zostało już złożone." };

  try {
    const placed = await db.$transaction(
      async (tx) => {
        const cart = await tx.cart.findUnique({
          where: { userId },
          select: { id: true, items: { select: { productId: true, quantity: true }, orderBy: { productId: "asc" } } },
        });
        if (!cart || cart.items.length === 0) throw new CheckoutAbort(failure("INVALID_INPUT", "Koszyk jest pusty."));

        // Ordered by productId: concurrent checkouts lock products in the same order (no deadlocks).
        const lines = [];
        for (const { productId, quantity } of cart.items) {
          const rows = await tx.$queryRaw<{ id: number; code: string; name: string; price: number }[]>`
            UPDATE "Product" SET "amount" = "amount" - ${quantity}
            WHERE "id" = ${productId} AND "amount" >= ${quantity}
            RETURNING "id", "code", "name", "price"`;
          if (rows.length !== 1) {
            const product = await tx.product.findUnique({ where: { id: productId }, select: { name: true, amount: true } });
            throw new CheckoutAbort(
              failure("INSUFFICIENT_STOCK", `Brak wystarczającej ilości: ${product?.name ?? `produkt ${productId}`} (dostępne: ${product?.amount ?? 0} szt.). Popraw koszyk.`, {
                available: product?.amount ?? 0,
              }),
            );
          }
          const [{ code, name, price }] = rows;
          lines.push({
            productId,
            productCode: code,
            productName: name,
            unitPrice: price,
            quantity,
            lineTotal: BigInt(price) * BigInt(quantity),
          });
        }

        const [{ value: sequence }] = await tx.$queryRaw<{ value: number }[]>`SELECT nextval('order_number_seq')::int AS value`;
        const placedAt = new Date();
        const order = await tx.order.create({
          data: {
            number: orderNumber(sequence, placedAt),
            userId,
            status: "PENDING",
            placedAt,
            requestKey,
            totalGrosze: lines.reduce((sum, line) => sum + line.lineTotal, 0n),
            items: { create: lines },
          },
          select: { id: true, number: true },
        });
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        return { orderId: order.id, number: order.number, replayed: false };
      },
      { timeout: 15_000, maxWait: 5_000 },
    );
    return { ok: true, value: placed, message: `Złożono zamówienie ${placed.number}.` };
  } catch (error) {
    if (error instanceof CheckoutAbort) {
      // An empty cart may mean a parallel identical request has just placed the order.
      const replay = await existingOrder(db, userId, requestKey);
      if (replay) return { ok: true, value: replay, message: "To zamówienie zostało już złożone." };
      return error.result;
    }
    // A concurrent identical request won the UNIQUE (userId, requestKey) race: return its order.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const replay = await existingOrder(db, userId, requestKey);
      if (replay) return { ok: true, value: replay, message: "To zamówienie zostało już złożone." };
    }
    throw error;
  }
}
