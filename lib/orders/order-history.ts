import "server-only";

// Order history (Lab 09 extension). Reads only orders whose userId equals the session owner,
// and shows only values stored with the order (snapshot) - never the current product price or name.
import type { OrderStatus, PrismaClient } from "@/lib/generated/prisma/client";

const ORDER_NUMBER = /^ZAM-[0-9]{4}-[0-9]{6}$/;

export interface OrderSummary {
  number: string;
  status: OrderStatus;
  placedAt: string;
  totalGrosze: bigint;
  itemCount: number;
}

export interface OrderDetail extends Omit<OrderSummary, "itemCount"> {
  items: {
    productCode: string;
    productName: string;
    unitPrice: number;
    quantity: number;
    lineTotal: bigint;
    /** Link to the live product; null when it was deleted (ON DELETE SET NULL) - the line stays. */
    productId: number | null;
  }[];
}

export async function listOrdersForUser(db: PrismaClient, userId: string): Promise<OrderSummary[]> {
  const orders = await db.order.findMany({
    where: { userId },
    orderBy: [{ placedAt: "desc" }, { id: "desc" }],
    select: { number: true, status: true, placedAt: true, totalGrosze: true, items: { select: { quantity: true } } },
  });
  return orders.map(({ items, placedAt, ...order }) => ({
    ...order,
    placedAt: placedAt.toISOString(),
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
  }));
}

/**
 * One order of the owner, or null. The owner is part of the query, so somebody else's order number
 * and a number that does not exist give the same result (no information about other users).
 */
export async function getOrderForUser(db: PrismaClient, userId: string, rawNumber: unknown): Promise<OrderDetail | null> {
  if (typeof rawNumber !== "string" || !ORDER_NUMBER.test(rawNumber)) return null;
  const order = await db.order.findFirst({
    where: { number: rawNumber, userId },
    select: {
      number: true,
      status: true,
      placedAt: true,
      totalGrosze: true,
      items: {
        orderBy: { id: "asc" },
        select: { productCode: true, productName: true, unitPrice: true, quantity: true, lineTotal: true, productId: true },
      },
    },
  });
  return order ? { ...order, placedAt: order.placedAt.toISOString() } : null;
}
