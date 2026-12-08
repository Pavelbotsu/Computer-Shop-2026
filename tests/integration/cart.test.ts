// Extension "cart model": User / Cart / CartItem rules enforced by the database.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog } from "@/prisma/seed-catalog";
import { DEMO_CART, DEMO_USER, seedDemoAccount } from "@/prisma/seed-demo";
import { createTestClient, databaseRejection, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const products = validateProducts(JSON.parse(readFileSync("data/products.json", "utf8")));

async function freshUser(id: string) {
  return prisma.user.create({ data: { id, name: `Test ${id}`, email: `${id}@example.com` } });
}

beforeAll(async () => {
  await truncateCatalog(prisma);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "user" CASCADE`);
  await seedCatalog(prisma, products);
});
afterAll(() => prisma.$disconnect());

describe("demo account seed", () => {
  it("creates the fictional user with every Better Auth field and a cart, idempotently", async () => {
    await seedDemoAccount(prisma);
    await seedDemoAccount(prisma);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: DEMO_USER.id }, include: { cart: { include: { items: true } } } });
    expect(user).toMatchObject({ name: DEMO_USER.name, email: DEMO_USER.email, emailVerified: true, image: null });
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.updatedAt).toBeInstanceOf(Date);
    expect(await prisma.cart.count({ where: { userId: DEMO_USER.id } })).toBe(1);
    expect(user.cart?.items.map(({ productId, quantity }) => ({ productId, quantity }))).toEqual(
      expect.arrayContaining([...DEMO_CART]),
    );
    expect(user.cart?.items).toHaveLength(DEMO_CART.length);
  });
});

describe("cart constraints", () => {
  it.each([0, 100, -1])("rejects quantity %s (CHECK 1..99)", async (quantity) => {
    const user = await freshUser(`q${quantity + 10}`);
    const cart = await prisma.cart.create({ data: { userId: user.id } });
    const rejection = await databaseRejection(prisma.cartItem.create({ data: { cartId: cart.id, productId: 1, quantity } }));
    expect(rejection.sqlState).toBe("23514");
    expect(rejection.message).toContain("cart_item_quantity_range");
  });

  it("accepts the boundary quantities 1 and 99", async () => {
    const user = await freshUser("bounds");
    const cart = await prisma.cart.create({ data: { userId: user.id } });
    await prisma.cartItem.create({ data: { cartId: cart.id, productId: 1, quantity: 1 } });
    await prisma.cartItem.create({ data: { cartId: cart.id, productId: 2, quantity: 99 } });
    expect(await prisma.cartItem.count({ where: { cartId: cart.id } })).toBe(2);
  });

  it("allows only one cart per user", async () => {
    const user = await freshUser("onecart");
    await prisma.cart.create({ data: { userId: user.id } });
    const rejection = await databaseRejection(prisma.cart.create({ data: { userId: user.id } }));
    expect(rejection.sqlState).toBe("23505");
  });

  it("does not repeat a product in one cart", async () => {
    const user = await freshUser("dupline");
    const cart = await prisma.cart.create({ data: { userId: user.id } });
    await prisma.cartItem.create({ data: { cartId: cart.id, productId: 3, quantity: 1 } });
    const rejection = await databaseRejection(prisma.cartItem.create({ data: { cartId: cart.id, productId: 3, quantity: 2 } }));
    expect(rejection.sqlState).toBe("23505");
    expect(rejection.message).toContain("CartItem_cartId_productId_key");
  });

  it("deletes the items together with the cart", async () => {
    const user = await freshUser("cascade");
    const cart = await prisma.cart.create({
      data: { userId: user.id, items: { create: [{ productId: 4, quantity: 1 }, { productId: 6, quantity: 3 }] } },
    });
    await prisma.cart.delete({ where: { id: cart.id } });
    expect(await prisma.cartItem.count({ where: { cartId: cart.id } })).toBe(0);
  });

  it("rejects a duplicate e-mail and a user without a valid e-mail", async () => {
    expect((await databaseRejection(prisma.user.create({ data: { id: "dup-mail", name: "X", email: DEMO_USER.email } }))).sqlState).toBe("23505");
    expect((await databaseRejection(prisma.user.create({ data: { id: "no-mail", name: "X", email: "not-an-email" } }))).message).toContain(
      "user_email_format",
    );
  });
});
