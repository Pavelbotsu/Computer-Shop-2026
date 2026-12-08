// Concurrent-write extension (Lab 09): the same user on two devices (two real sessions) sends
// conflicting cart operations at the same time. Each race is repeated to hit different interleavings.
//
// Conflict policy (documented in the README):
//   setQuantity vs setQuantity -> last committed write wins; each write is validated atomically
//                                 (owner + 1..99 + stock in ONE UPDATE), so the result is always one
//                                 of the requested values.
//   setQuantity vs removeItem  -> whichever commits first; a removed line is never resurrected by an
//                                 UPDATE (it answers NOT_FOUND), so the line ends removed either way.
//   addProduct  vs removeItem  -> the line ends either removed or re-created with quantity 1.
//   always: at most one line per (cart, product), quantity within 1..99 and within the stock checked
//           at the time of the write. A disabled button in one browser cannot guarantee any of this -
//           a second tab, a second device or a direct POST bypasses it; the database must decide.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createProtectedCart, sessionUserIdFromHeaders } from "@/lib/cart/protected-cart";
import type { CartResult } from "@/lib/cart/cart-types";
import { createTestAuth, signedInHeaders } from "./test-auth";
import { createTestClient, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const auth = createTestAuth(prisma);
const USER = "user_two_devices";
const PRODUCT = 9401;
const ROUNDS = 25;

const cartFor = (headers: Headers) =>
  createProtectedCart({ db: () => prisma, getSessionUserId: () => sessionUserIdFromHeaders(auth, headers) });
const lines = () => prisma.cartItem.findMany({ where: { cart: { userId: USER } }, select: { id: true, quantity: true } });

let laptop: ReturnType<typeof cartFor>;
let phone: ReturnType<typeof cartFor>;

async function freshLine(quantity = 1): Promise<number> {
  await prisma.cartItem.deleteMany({ where: { cart: { userId: USER } } });
  expect((await laptop.addProduct(PRODUCT)).ok).toBe(true);
  const [line] = await lines();
  if (quantity > 1) expect((await laptop.setQuantity(line.id, quantity)).ok).toBe(true);
  return line.id;
}

beforeAll(async () => {
  await truncateCatalog(prisma);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "user" CASCADE`);
  const category = await prisma.category.create({ data: { code: "gpu", name: "Karta graficzna" } });
  await prisma.product.create({
    data: {
      id: PRODUCT, code: "RACE009401", name: "Karta do wyścigów", nameSortKey: "karta do wyścigów", description: "Test współbieżności",
      price: 99_900, amount: 50, date: new Date("2026-11-01T00:00:00.000Z"), image: "/images/products/gpu.webp", categoryId: category.id,
    },
  });
  await prisma.user.create({ data: { id: USER, name: "Dwa urządzenia", email: "two.devices@example.com" } });
  laptop = cartFor((await signedInHeaders(auth, USER)).headers);
  phone = cartFor((await signedInHeaders(auth, USER)).headers);
});
beforeEach(() => prisma.product.update({ where: { id: PRODUCT }, data: { amount: 50 } }));
afterAll(() => prisma.$disconnect());

const outcome = (r: CartResult<unknown>) => (r.ok ? "ok" : r.code);

describe("two sessions of the same user", () => {
  it("setQuantity vs setQuantity: last write wins, always one of the requested values, one line", async () => {
    const seen = new Set<number>();
    for (let round = 0; round < ROUNDS; round++) {
      const item = await freshLine();
      const results = await Promise.all([laptop.setQuantity(item, 3), phone.setQuantity(item, 7)]);
      expect(results.map(outcome)).toEqual(["ok", "ok"]);
      const after = await lines();
      expect(after).toHaveLength(1);
      expect([3, 7]).toContain(after[0].quantity);
      seen.add(after[0].quantity);
    }
    expect(seen.size).toBeGreaterThanOrEqual(1); // which value wins depends on commit order
  });

  it("setQuantity vs setQuantity over the stock: the over-stock write is refused, the valid one stays", async () => {
    await prisma.product.update({ where: { id: PRODUCT }, data: { amount: 5 } });
    for (let round = 0; round < ROUNDS; round++) {
      const item = await freshLine();
      const [valid, tooMany] = await Promise.all([laptop.setQuantity(item, 5), phone.setQuantity(item, 6)]);
      expect(outcome(valid)).toBe("ok");
      expect(tooMany).toMatchObject({ ok: false, code: "INSUFFICIENT_STOCK", available: 5 });
      expect((await lines()).map((l) => l.quantity)).toEqual([5]);
    }
  });

  it("setQuantity vs removeItem: the line ends removed; a late update answers NOT_FOUND, never resurrects it", async () => {
    const outcomes = new Set<string>();
    for (let round = 0; round < ROUNDS; round++) {
      const item = await freshLine(2);
      const [set, removed] = await Promise.all([laptop.setQuantity(item, 9), phone.removeItem(item)]);
      expect(outcome(removed)).toBe("ok");
      expect(["ok", "NOT_FOUND"]).toContain(outcome(set));
      outcomes.add(outcome(set));
      expect(await lines()).toEqual([]);
    }
    expect(outcomes.size).toBeGreaterThanOrEqual(1);
  });

  it("addProduct vs removeItem: removed, or re-created once with quantity 1 - never two lines", async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const item = await freshLine(4);
      const [added, removed] = await Promise.all([laptop.addProduct(PRODUCT), phone.removeItem(item)]);
      expect(outcome(removed)).toBe("ok");
      expect(outcome(added)).toBe("ok");
      const after = await lines();
      expect(after.length).toBeLessThanOrEqual(1);
      if (after.length === 1) expect(after[0].quantity).toBe(1); // remove first, then a new line
    }
  });

  it("parallel adds from both devices never create a duplicate line or exceed the stock", async () => {
    await prisma.product.update({ where: { id: PRODUCT }, data: { amount: 6 } });
    await prisma.cartItem.deleteMany({ where: { cart: { userId: USER } } });
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => (i % 2 ? laptop : phone).addProduct(PRODUCT)));
    expect(results.filter((r) => r.ok)).toHaveLength(6);
    expect((await lines()).map((l) => l.quantity)).toEqual([6]);
  });
});
