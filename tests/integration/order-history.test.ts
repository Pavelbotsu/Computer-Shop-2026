// History extension (Lab 09): each user sees only their own orders, with values frozen at purchase.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProtectedOrders } from "@/lib/orders/my-orders";
import { getOrderForUser, listOrdersForUser } from "@/lib/orders/order-history";
import { sessionUserIdFromHeaders } from "@/lib/cart/protected-cart";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog } from "@/prisma/seed-catalog";
import { DEMO_ORDERS, DEMO_OWNERS, seedDemoAccount, seedDemoOrders } from "@/prisma/seed-demo";
import { createTestAuth, signedInHeaders } from "./test-auth";
import { createTestClient, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const auth = createTestAuth(prisma);
const A = DEMO_OWNERS.a;
const B = DEMO_OWNERS.b;
const numbersOf = (owner: "a" | "b") => DEMO_ORDERS.filter((o) => o.owner === owner).map((o) => o.number);

beforeAll(async () => {
  await truncateCatalog(prisma);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "user" CASCADE`);
  await seedCatalog(prisma, validateProducts(JSON.parse(readFileSync("data/products.json", "utf8"))));
  await seedDemoAccount(prisma);
  await seedDemoOrders(prisma);
});
afterAll(() => prisma.$disconnect());

describe("order history of two fictional users", () => {
  it("lists only the user's own orders, newest first", async () => {
    const listA = await listOrdersForUser(prisma, A);
    const listB = await listOrdersForUser(prisma, B);
    expect(listA.map((o) => o.number).sort()).toEqual(numbersOf("a").sort());
    expect(listB.map((o) => o.number).sort()).toEqual(numbersOf("b").sort());
    const dates = listA.map((o) => o.placedAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("A asking for B's order number gets the same null as for a missing number", async () => {
    const bNumber = numbersOf("b")[0];
    expect(await getOrderForUser(prisma, B, bNumber)).not.toBeNull();
    expect(await getOrderForUser(prisma, A, bNumber)).toBeNull();
    expect(await getOrderForUser(prisma, A, "ZAM-2026-999999")).toBeNull();
    for (const bad of ["", "1", "ZAM-26-1", "ZAM-2026-000001' OR 1=1 --", 5, null]) {
      expect(await getOrderForUser(prisma, A, bad)).toBeNull();
    }
  });

  it("shows stored values: price/name changes and a deleted product do not alter the history", async () => {
    const number = numbersOf("b")[0]; // contains products 9 and 14
    const before = await getOrderForUser(prisma, B, number);

    await prisma.product.update({ where: { id: 9 }, data: { price: 1, name: "Nowa nazwa produktu" } });
    await prisma.product.delete({ where: { id: 14 } }); // not in any cart; OrderItem.productId -> NULL
    const after = await getOrderForUser(prisma, B, number);

    expect(after?.totalGrosze).toBe(before?.totalGrosze);
    const snapshot = (items: NonNullable<typeof before>["items"] = []) =>
      items.map(({ productCode, productName, unitPrice, quantity, lineTotal }) => ({ productCode, productName, unitPrice, quantity, lineTotal }));
    expect(snapshot(after?.items)).toEqual(snapshot(before?.items));
    expect(after?.items.find((item) => item.productCode === before?.items[1].productCode)?.productId).toBeNull();
  });
});

describe("history through the session", () => {
  const ordersFor = (headers: Headers) =>
    createProtectedOrders({ db: () => prisma, getSessionUserId: () => sessionUserIdFromHeaders(auth, headers) });

  it("is unavailable without a session and limited to the session owner with one", async () => {
    expect(await ordersFor(new Headers()).list()).toBeNull();
    expect(await ordersFor(new Headers()).get(numbersOf("a")[0])).toBeUndefined();

    const { headers } = await signedInHeaders(auth, A);
    const mine = ordersFor(headers);
    expect((await mine.list())?.map((o) => o.number).sort()).toEqual(numbersOf("a").sort());
    expect(await mine.get(numbersOf("b")[0])).toBeNull(); // B's order via A's session
  });
});
