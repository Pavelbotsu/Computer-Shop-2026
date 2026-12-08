// Cart data module (Lab 09) on the test database, with two fictional users A and B and dedicated
// products (ids 9001+), so the demo catalog is never touched. The owner id is passed explicitly here;
// where that id comes from (the session) is tested in protected-cart.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addProductForUser, getCartForUser, removeItemForUser, setQuantityForUser } from "@/lib/cart/cart-service";
import { createTestClient, databaseRejection, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const A = "user_test_a";
const B = "user_test_b";
const P = { plenty: 9001, lastOne: 9002, soldOut: 9003, many: 9004 } as const;
const PRICE = { [P.plenty]: 12_345, [P.lastOne]: 50_000, [P.soldOut]: 999, [P.many]: 2_147_483_647 } as const;

async function resetData() {
  await truncateCatalog(prisma); // also empties Cart/CartItem through ON DELETE / TRUNCATE CASCADE
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "user" CASCADE`);
  const category = await prisma.category.create({ data: { code: "gpu", name: "Karta graficzna" } });
  const make = (id: number, amount: number) =>
    prisma.product.create({
      data: {
        id, code: `CART${String(id).padStart(6, "0")}`, name: `Produkt ${id}`, nameSortKey: `produkt ${id}`,
        description: "Test koszyka", price: PRICE[id as keyof typeof PRICE], amount,
        date: new Date("2026-11-01T00:00:00.000Z"), image: "/images/products/gpu.webp", categoryId: category.id,
      },
    });
  await Promise.all([make(P.plenty, 10), make(P.lastOne, 1), make(P.soldOut, 0), make(P.many, 500)]);
  for (const id of [A, B]) {
    await prisma.user.create({ data: { id, name: `Użytkownik ${id.slice(-1).toUpperCase()}`, email: `${id}@example.com` } });
  }
}

const lines = async (userId: string) =>
  (await getCartForUser(prisma, userId)).items.map(({ productId, quantity }) => ({ productId, quantity }));
const cartSnapshot = () => prisma.cartItem.findMany({ orderBy: { id: "asc" }, include: { cart: { select: { userId: true } } } });

beforeAll(resetData);
beforeEach(async () => {
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.product.update({ where: { id: P.plenty }, data: { amount: 10 } });
  await prisma.product.update({ where: { id: P.lastOne }, data: { amount: 1 } });
});
afterAll(() => prisma.$disconnect());

describe("getMyCart", () => {
  it("returns an empty cart with total 0 when the user has no cart row", async () => {
    expect(await getCartForUser(prisma, A)).toEqual({ items: [], totalGrosze: 0n, itemCount: 0, hasProblems: false });
    expect(await prisma.cart.count()).toBe(0); // reading never creates a cart
  });
});

describe("addProduct", () => {
  it("creates the cart on the first write and increments an existing line without duplicates", async () => {
    expect((await addProductForUser(prisma, A, P.plenty)).ok).toBe(true);
    expect((await addProductForUser(prisma, A, String(P.plenty))).ok).toBe(true);
    expect(await lines(A)).toEqual([{ productId: P.plenty, quantity: 2 }]);
    expect(await prisma.cart.count({ where: { userId: A } })).toBe(1);
    expect(await prisma.cartItem.count()).toBe(1);
  });

  it("computes prices and totals on the server from current product data", async () => {
    await addProductForUser(prisma, A, P.plenty);
    await addProductForUser(prisma, A, P.plenty);
    await addProductForUser(prisma, A, P.lastOne);
    const cart = await getCartForUser(prisma, A);
    expect(cart.totalGrosze).toBe(2n * 12_345n + 50_000n);
    expect(cart.itemCount).toBe(3);
    // A price change is reflected immediately - the cart stores no price.
    await prisma.product.update({ where: { id: P.plenty }, data: { price: 10_000 } });
    expect((await getCartForUser(prisma, A)).totalGrosze).toBe(2n * 10_000n + 50_000n);
    await prisma.product.update({ where: { id: P.plenty }, data: { price: 12_345 } });
  });

  it("keeps bigint precision for large totals", async () => {
    await prisma.product.update({ where: { id: P.many }, data: { amount: 500 } });
    for (let i = 0; i < 99; i++) await addProductForUser(prisma, A, P.many);
    expect((await getCartForUser(prisma, A)).totalGrosze).toBe(99n * 2_147_483_647n);
  });

  it.each([
    [0, "INVALID_INPUT"],
    [-1, "INVALID_INPUT"],
    [1.5, "INVALID_INPUT"],
    ["9001abc", "INVALID_INPUT"],
    [2147483648, "INVALID_INPUT"],
    [123_456, "PRODUCT_NOT_FOUND"],
    [P.soldOut, "UNAVAILABLE"],
  ])("rejects product %j with %s and changes nothing", async (raw, code) => {
    const result = await addProductForUser(prisma, A, raw);
    expect(result).toMatchObject({ ok: false, code });
    expect(await prisma.cartItem.count()).toBe(0);
  });

  it("does not exceed the stock", async () => {
    expect((await addProductForUser(prisma, A, P.lastOne)).ok).toBe(true);
    expect(await addProductForUser(prisma, A, P.lastOne)).toMatchObject({ ok: false, code: "INSUFFICIENT_STOCK", available: 1 });
    expect(await lines(A)).toEqual([{ productId: P.lastOne, quantity: 1 }]);
  });

  it("does not exceed 99 units", async () => {
    for (let i = 0; i < 99; i++) await addProductForUser(prisma, A, P.many);
    expect(await addProductForUser(prisma, A, P.many)).toMatchObject({ ok: false, code: "QUANTITY_LIMIT" });
    expect(await lines(A)).toEqual([{ productId: P.many, quantity: 99 }]);
  });

  it("never reserves stock: Product.amount is unchanged", async () => {
    await addProductForUser(prisma, A, P.plenty);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: P.plenty } })).amount).toBe(10);
  });
});

describe("concurrent addProduct (same user, same product)", () => {
  it("two parallel adds give +2 when the stock allows it - one line, no duplicate", async () => {
    await addProductForUser(prisma, A, P.plenty); // quantity 1
    const results = await Promise.all([addProductForUser(prisma, A, P.plenty), addProductForUser(prisma, A, P.plenty)]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await lines(A)).toEqual([{ productId: P.plenty, quantity: 3 }]);
  });

  it("two parallel FIRST adds (no cart, no line yet) create one cart and one line with quantity 2", async () => {
    const results = await Promise.all([addProductForUser(prisma, A, P.plenty), addProductForUser(prisma, A, P.plenty)]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await prisma.cart.count({ where: { userId: A } })).toBe(1);
    expect(await lines(A)).toEqual([{ productId: P.plenty, quantity: 2 }]);
  });

  it("with one unit left exactly one of two parallel adds succeeds", async () => {
    await prisma.product.update({ where: { id: P.plenty }, data: { amount: 2 } });
    await addProductForUser(prisma, A, P.plenty); // quantity 1, one more unit fits
    const results = await Promise.all([addProductForUser(prisma, A, P.plenty), addProductForUser(prisma, A, P.plenty)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ code: "INSUFFICIENT_STOCK" });
    expect(await lines(A)).toEqual([{ productId: P.plenty, quantity: 2 }]);
  });

  it("at 98 units, two parallel adds stop at the limit of 99", async () => {
    for (let i = 0; i < 98; i++) await addProductForUser(prisma, A, P.many);
    const results = await Promise.all([addProductForUser(prisma, A, P.many), addProductForUser(prisma, A, P.many)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await lines(A)).toEqual([{ productId: P.many, quantity: 99 }]);
  });
});

describe("setQuantity and removeItem: only the owner's lines", () => {
  async function itemOf(userId: string, productId: number) {
    await addProductForUser(prisma, userId, productId);
    return (await prisma.cartItem.findFirstOrThrow({ where: { productId, cart: { userId } } })).id;
  }

  it("sets a validated quantity in an own line", async () => {
    const item = await itemOf(A, P.plenty);
    expect(await setQuantityForUser(prisma, A, item, "5")).toMatchObject({ ok: true, value: { quantity: 5 } });
    expect(await lines(A)).toEqual([{ productId: P.plenty, quantity: 5 }]);
  });

  it.each([0, -1, 1.5, 100, "", "x"])("rejects quantity %j without changing the line", async (quantity) => {
    const item = await itemOf(A, P.plenty);
    expect(await setQuantityForUser(prisma, A, item, quantity)).toMatchObject({ ok: false, code: "INVALID_INPUT", field: "quantity" });
    expect(await lines(A)).toEqual([{ productId: P.plenty, quantity: 1 }]);
  });

  it("rejects a quantity above the current stock and reports what is available", async () => {
    const item = await itemOf(A, P.plenty);
    expect(await setQuantityForUser(prisma, A, item, 11)).toMatchObject({ ok: false, code: "INSUFFICIENT_STOCK", available: 10 });
  });

  it("A cannot change or remove B's line - same answer as for a missing id, B unchanged", async () => {
    const itemB = await itemOf(B, P.plenty);
    const before = await cartSnapshot();

    const otherSet = await setQuantityForUser(prisma, A, itemB, 7);
    const missingSet = await setQuantityForUser(prisma, A, 999_999, 7);
    expect(otherSet).toEqual(missingSet); // no difference that would reveal that B's item exists
    expect(otherSet).toMatchObject({ ok: false, code: "NOT_FOUND" });

    expect(await removeItemForUser(prisma, A, itemB)).toEqual(await removeItemForUser(prisma, A, 999_999));
    expect(await cartSnapshot()).toEqual(before);
    expect(await lines(B)).toEqual([{ productId: P.plenty, quantity: 1 }]);
    expect(await lines(A)).toEqual([]); // A's read never includes B's data
  });

  it("removes only an own line; the cart total is recomputed", async () => {
    const item = await itemOf(A, P.plenty);
    await itemOf(A, P.lastOne);
    expect(await removeItemForUser(prisma, A, item)).toMatchObject({ ok: true });
    const cart = await getCartForUser(prisma, A);
    expect(cart.items.map((i) => i.productId)).toEqual([P.lastOne]);
    expect(cart.totalGrosze).toBe(50_000n);
  });

  it("flags a line that no longer fits the stock and lets the user reduce or remove it", async () => {
    const item = await itemOf(A, P.plenty);
    await setQuantityForUser(prisma, A, item, 5);
    await prisma.product.update({ where: { id: P.plenty }, data: { amount: 3 } });
    expect((await getCartForUser(prisma, A)).items[0]).toMatchObject({ problem: "EXCEEDS_STOCK", available: 3, quantity: 5 });
    expect((await setQuantityForUser(prisma, A, item, 3)).ok).toBe(true);
    expect((await getCartForUser(prisma, A)).hasProblems).toBe(false);

    await prisma.product.update({ where: { id: P.plenty }, data: { amount: 0 } });
    expect((await getCartForUser(prisma, A)).items[0].problem).toBe("UNAVAILABLE");
    expect((await removeItemForUser(prisma, A, item)).ok).toBe(true);
  });
});

describe("database constraints without the validator", () => {
  it.each([0, 100, -3])("rejects quantity %s (CHECK 1..99)", async (quantity) => {
    await addProductForUser(prisma, A, P.plenty);
    const item = await prisma.cartItem.findFirstOrThrow();
    const rejection = await databaseRejection(prisma.cartItem.update({ where: { id: item.id }, data: { quantity } }));
    expect(rejection.sqlState).toBe("23514");
    expect(rejection.message).toContain("cart_item_quantity_range");
  });

  it("rejects a duplicate (cartId, productId) line", async () => {
    await addProductForUser(prisma, A, P.plenty);
    const item = await prisma.cartItem.findFirstOrThrow();
    const rejection = await databaseRejection(prisma.cartItem.create({ data: { cartId: item.cartId, productId: P.plenty, quantity: 1 } }));
    expect(rejection.sqlState).toBe("23505");
  });

  it("blocks deleting a product that is in a cart (ON DELETE RESTRICT)", async () => {
    await addProductForUser(prisma, A, P.plenty);
    const rejection = await databaseRejection(prisma.product.delete({ where: { id: P.plenty } }));
    expect(rejection.sqlState).toBe("23503");
  });

  it("deleting a cart deletes its lines", async () => {
    await addProductForUser(prisma, A, P.plenty);
    await prisma.cart.delete({ where: { userId: A } });
    expect(await prisma.cartItem.count()).toBe(0);
  });
});
