// Demo data for the relation extensions (Lab 08): a fictional account and its cart.
// Requires the catalog (seedCatalog) to be imported first. Idempotent: every row is upserted by a
// stable key, nothing is deleted.
import type { PrismaClient } from "@/lib/generated/prisma/client";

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
