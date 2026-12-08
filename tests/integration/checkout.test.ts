// Checkout extension (Lab 09): one transaction - owner, prices, conditional stock decrement,
// snapshot order, cart cleared. Idempotent per request key; the last unit is sold once.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addProductForUser, setQuantityForUser } from "@/lib/cart/cart-service";
import { createProtectedCart, sessionUserIdFromHeaders } from "@/lib/cart/protected-cart";
import { checkoutForUser } from "@/lib/orders/checkout";
import { createTestAuth, signedInHeaders } from "./test-auth";
import { createTestClient, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const auth = createTestAuth(prisma);
const A = "user_checkout_a";
const B = "user_checkout_b";
const P = { cheap: 9201, single: 9202, last: 9203 } as const;
const PRICE = { [P.cheap]: 10_000, [P.single]: 20_000, [P.last]: 2_147_483_647 } as const;

const stock = async (id: number) => (await prisma.product.findUniqueOrThrow({ where: { id } })).amount;
const cartLines = (userId: string) =>
  prisma.cartItem.findMany({ where: { cart: { userId } }, orderBy: { productId: "asc" }, select: { productId: true, quantity: true } });
const setStock = (id: number, amount: number) => prisma.product.update({ where: { id }, data: { amount } });
async function fill(userId: string, productId: number, quantity: number) {
  await addProductForUser(prisma, userId, productId);
  const item = await prisma.cartItem.findFirstOrThrow({ where: { productId, cart: { userId } } });
  if (quantity > 1) expect((await setQuantityForUser(prisma, userId, item.id, quantity)).ok).toBe(true);
}

beforeAll(async () => {
  await truncateCatalog(prisma);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "user" CASCADE`);
  const category = await prisma.category.create({ data: { code: "disk", name: "Dysk" } });
  for (const id of Object.values(P)) {
    await prisma.product.create({
      data: {
        id, code: `CHCK${String(id).padStart(6, "0")}`, name: `Dysk ${id}`, nameSortKey: `dysk ${id}`, description: "Test zakupu",
        price: PRICE[id], amount: 5, date: new Date("2026-11-01T00:00:00.000Z"), image: "/images/products/disk.webp", categoryId: category.id,
      },
    });
  }
  for (const id of [A, B]) await prisma.user.create({ data: { id, name: `Kupujący ${id.slice(-1)}`, email: `${id}@example.com` } });
});

beforeEach(async () => {
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  for (const id of Object.values(P)) await setStock(id, 5);
});

afterAll(() => prisma.$disconnect());

describe("checkout", () => {
  it("creates an order with a price snapshot, decrements stock and empties only the owner's cart", async () => {
    await fill(A, P.cheap, 2);
    await fill(A, P.single, 1);
    await fill(B, P.cheap, 1);

    const result = await checkoutForUser(prisma, A, randomUUID());
    expect(result).toMatchObject({ ok: true, value: { replayed: false } });
    if (!result.ok) return;

    const order = await prisma.order.findUniqueOrThrow({ where: { id: result.value.orderId }, include: { items: { orderBy: { productId: "asc" } } } });
    expect(order.userId).toBe(A);
    expect(order.number).toMatch(/^ZAM-\d{4}-\d{6}$/);
    expect(order.totalGrosze).toBe(2n * 10_000n + 20_000n);
    expect(order.items.map(({ productId, productCode, productName, unitPrice, quantity, lineTotal }) => ({ productId, productCode, productName, unitPrice, quantity, lineTotal }))).toEqual([
      { productId: P.cheap, productCode: "CHCK009201", productName: "Dysk 9201", unitPrice: 10_000, quantity: 2, lineTotal: 20_000n },
      { productId: P.single, productCode: "CHCK009202", productName: "Dysk 9202", unitPrice: 20_000, quantity: 1, lineTotal: 20_000n },
    ]);
    expect([await stock(P.cheap), await stock(P.single)]).toEqual([3, 4]);
    expect(await cartLines(A)).toEqual([]);
    expect(await cartLines(B)).toEqual([{ productId: P.cheap, quantity: 1 }]); // B untouched
  });

  it("is idempotent: the same request key returns the same order (sequential retry)", async () => {
    await fill(A, P.cheap, 1);
    const key = randomUUID();
    const first = await checkoutForUser(prisma, A, key);
    await fill(A, P.cheap, 1); // the user keeps shopping; the retried request must not order this
    const retry = await checkoutForUser(prisma, A, key);
    expect(first.ok && retry.ok && retry.value.orderId === first.value.orderId && retry.value.replayed).toBe(true);
    expect(await prisma.order.count()).toBe(1);
    expect(await stock(P.cheap)).toBe(4);
  });

  it("is idempotent under concurrency: two parallel identical requests place one order", async () => {
    await fill(A, P.cheap, 2);
    const key = randomUUID();
    const [one, two] = await Promise.all([checkoutForUser(prisma, A, key), checkoutForUser(prisma, A, key)]);
    expect(one.ok && two.ok).toBe(true);
    if (one.ok && two.ok) expect(one.value.orderId).toBe(two.value.orderId);
    expect(await prisma.order.count()).toBe(1);
    expect(await stock(P.cheap)).toBe(3); // decremented once
  });

  it("sells the last unit once when two buyers check out at the same time", async () => {
    await setStock(P.last, 1);
    await fill(A, P.last, 1);
    await fill(B, P.last, 1);
    const results = await Promise.all([checkoutForUser(prisma, A, randomUUID()), checkoutForUser(prisma, B, randomUUID())]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ code: "INSUFFICIENT_STOCK" });
    expect(await stock(P.last)).toBe(0);
    expect(await prisma.order.count()).toBe(1);
    // The loser's cart is intact (whole transaction rolled back).
    const loser = results[0].ok ? B : A;
    expect(await cartLines(loser)).toEqual([{ productId: P.last, quantity: 1 }]);
  });

  it("rolls everything back when one line lacks stock", async () => {
    await fill(A, P.cheap, 3);
    await fill(A, P.single, 2);
    await setStock(P.single, 1); // second line no longer fits
    const result = await checkoutForUser(prisma, A, randomUUID());
    expect(result).toMatchObject({ ok: false, code: "INSUFFICIENT_STOCK", available: 1 });
    expect([await stock(P.cheap), await stock(P.single)]).toEqual([5, 1]); // first decrement undone
    expect(await prisma.order.count()).toBe(0);
    expect(await cartLines(A)).toHaveLength(2);
  });

  it("keeps the order values when the product price or name changes later", async () => {
    await fill(A, P.cheap, 1);
    const result = await checkoutForUser(prisma, A, randomUUID());
    if (!result.ok) throw new Error("checkout failed");
    await prisma.product.update({ where: { id: P.cheap }, data: { price: 1, name: "Zmieniona nazwa" } });
    const order = await prisma.order.findUniqueOrThrow({ where: { id: result.value.orderId }, include: { items: true } });
    expect(order.totalGrosze).toBe(10_000n);
    expect(order.items[0]).toMatchObject({ unitPrice: 10_000, productName: "Dysk 9201" });
    await prisma.product.update({ where: { id: P.cheap }, data: { price: PRICE[P.cheap], name: "Dysk 9201" } });
  });

  it("totals stay exact in BIGINT grosze", async () => {
    await fill(A, P.last, 5);
    const result = await checkoutForUser(prisma, A, randomUUID());
    if (!result.ok) throw new Error("checkout failed");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: result.value.orderId } })).totalGrosze).toBe(5n * 2_147_483_647n);
  });

  it.each([["", "INVALID_INPUT"], ["not-a-uuid", "INVALID_INPUT"], [42, "INVALID_INPUT"]])("rejects request key %j", async (key, code) => {
    await fill(A, P.cheap, 1);
    expect(await checkoutForUser(prisma, A, key)).toMatchObject({ ok: false, code });
    expect(await prisma.order.count()).toBe(0);
  });

  it("refuses an empty cart without creating an order", async () => {
    expect(await checkoutForUser(prisma, A, randomUUID())).toMatchObject({ ok: false, code: "INVALID_INPUT", message: "Koszyk jest pusty." });
    expect(await prisma.order.count()).toBe(0);
  });
});

describe("checkout through the protected layer", () => {
  const cartFor = (headers: Headers) =>
    createProtectedCart({ db: () => prisma, getSessionUserId: () => sessionUserIdFromHeaders(auth, headers) });

  it("refuses without a session and orders only the session owner's cart", async () => {
    await fill(A, P.cheap, 1);
    await fill(B, P.single, 1);
    expect(await cartFor(new Headers()).checkout(randomUUID())).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    expect(await prisma.order.count()).toBe(0);

    const { headers } = await signedInHeaders(auth, A);
    const result = await cartFor(headers).checkout(randomUUID());
    expect(result.ok).toBe(true);
    const orders = await prisma.order.findMany({ select: { userId: true } });
    expect(orders).toEqual([{ userId: A }]);
    expect(await cartLines(B)).toEqual([{ productId: P.single, quantity: 1 }]);
  });
});
