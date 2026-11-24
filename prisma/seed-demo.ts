// Demo data for the relation extensions (Lab 08): a fictional account, its cart and its orders.
// Requires the catalog (seedCatalog) to be imported first. Idempotent: every row is upserted by a
// stable key, nothing is deleted.
import type { OrderStatus, PrismaClient } from "@/lib/generated/prisma/client";
import { createOrderWithSnapshot, type OrderLineRequest } from "@/lib/orders/order-snapshot";

/** Fictional account with every field Better Auth requires. example.com is a reserved domain. */
export const DEMO_USER = {
  id: "user_demo_pb_14k1",
  name: "Konto demonstracyjne",
  email: "demo.klient@example.com",
  emailVerified: true,
  image: null,
} as const;

/** Demo cart lines: (product id, quantity 1..99). */
export const DEMO_CART: ReadonlyArray<{ productId: number; quantity: number }> = [
  { productId: 5, quantity: 1 },
  { productId: 30, quantity: 2 },
];

export async function seedDemoAccount(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const profile = {
      name: DEMO_USER.name,
      email: DEMO_USER.email,
      emailVerified: DEMO_USER.emailVerified,
      image: DEMO_USER.image,
    };
    await tx.user.upsert({ where: { id: DEMO_USER.id }, create: { id: DEMO_USER.id, ...profile }, update: profile });

    const cart = await tx.cart.upsert({
      where: { userId: DEMO_USER.id },
      create: { userId: DEMO_USER.id },
      update: {},
      select: { id: true },
    });

    for (const line of DEMO_CART) {
      await tx.cartItem.upsert({
        where: { cartId_productId: { cartId: cart.id, productId: line.productId } },
        create: { cartId: cart.id, ...line },
        update: { quantity: line.quantity },
      });
    }
  });
}

/** Four deterministic demo orders: fixed numbers, statuses, dates and lines. */
export const DEMO_ORDERS: ReadonlyArray<{
  number: string;
  status: OrderStatus;
  placedAt: string;
  lines: readonly OrderLineRequest[];
}> = [
  { number: "ZAM-2026-000001", status: "DELIVERED", placedAt: "2026-09-02T09:15:00.000Z", lines: [{ productId: 5, quantity: 1 }, { productId: 3, quantity: 2 }] },
  { number: "ZAM-2026-000002", status: "SHIPPED", placedAt: "2026-09-20T14:30:00.000Z", lines: [{ productId: 30, quantity: 1 }] },
  { number: "ZAM-2026-000003", status: "PAID", placedAt: "2026-10-05T18:45:00.000Z", lines: [{ productId: 97, quantity: 1 }, { productId: 4, quantity: 2 }, { productId: 7, quantity: 4 }] },
  { number: "ZAM-2026-000004", status: "CANCELLED", placedAt: "2026-10-28T08:00:00.000Z", lines: [{ productId: 12, quantity: 1 }] },
];

/**
 * Orders are history: an order that already exists (same number) is NEVER rewritten - not even
 * when the catalog seed has reset product prices. Missing orders are created with a snapshot of
 * the current catalog.
 */
export async function seedDemoOrders(prisma: PrismaClient): Promise<number> {
  let created = 0;
  for (const order of DEMO_ORDERS) {
    const existing = await prisma.order.findUnique({ where: { number: order.number }, select: { id: true } });
    if (existing) continue;
    await createOrderWithSnapshot(prisma, { ...order, userId: DEMO_USER.id, placedAt: new Date(order.placedAt) });
    created += 1;
  }
  return created;
}
