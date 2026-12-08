// Protected cart layer (Lab 09): the owner comes from the session of the request - real Better Auth
// sessions in the test database (testUtils), real signed cookies, real getSession().
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createProtectedCart, sessionUserIdFromHeaders } from "@/lib/cart/protected-cart";
import { createTestAuth, signedInHeaders } from "./test-auth";
import { createTestClient, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const auth = createTestAuth(prisma);
const A = "user_session_a";
const B = "user_session_b";
const PRODUCT = 9101;

/** The cart as the server sees it for a request carrying these headers. */
const cartFor = (headers: Headers) =>
  createProtectedCart({ db: () => prisma, getSessionUserId: () => sessionUserIdFromHeaders(auth, headers) });

const allLines = () =>
  prisma.cartItem.findMany({ orderBy: { id: "asc" }, select: { id: true, quantity: true, productId: true, cart: { select: { userId: true } } } });

let headersA: Headers;
let headersB: Headers;
let itemB: number;

beforeAll(async () => {
  await truncateCatalog(prisma);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "user" CASCADE`);
  const category = await prisma.category.create({ data: { code: "ram", name: "Pamięć RAM" } });
  await prisma.product.create({
    data: {
      id: PRODUCT, code: "SESS009101", name: "Moduł testowy", nameSortKey: "moduł testowy", description: "Test sesji",
      price: 25_000, amount: 50, date: new Date("2026-11-01T00:00:00.000Z"), image: "/images/products/ram.webp", categoryId: category.id,
    },
  });
  for (const id of [A, B]) await prisma.user.create({ data: { id, name: `Konto ${id.slice(-1)}`, email: `${id}@example.com` } });
});

beforeEach(async () => {
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.session.deleteMany();
  headersA = (await signedInHeaders(auth, A)).headers;
  headersB = (await signedInHeaders(auth, B)).headers;
  await cartFor(headersB).addProduct(PRODUCT);
  itemB = (await prisma.cartItem.findFirstOrThrow({ where: { cart: { userId: B } } })).id;
});

afterAll(() => prisma.$disconnect());

describe("owner comes from the verified session", () => {
  it("a signed-in user reads an empty cart and writes only to their own cart", async () => {
    expect(await cartFor(headersA).getMyCart()).toMatchObject({ items: [], totalGrosze: 0n });
    expect((await cartFor(headersA).addProduct(PRODUCT)).ok).toBe(true);
    const cart = await cartFor(headersA).getMyCart();
    expect(cart?.items.map((i) => i.quantity)).toEqual([1]);
    expect(await prisma.cart.findUnique({ where: { userId: A } })).not.toBeNull();
  });

  it("the session cookie is HttpOnly-signed data only; the user id is never taken from input", async () => {
    // Even a request that "claims" to be B through extra fields cannot change the owner:
    // the operations have no owner parameter at all - only productId / itemId / quantity.
    const result = await cartFor(headersA).addProduct(PRODUCT);
    expect(result.ok).toBe(true);
    expect(await prisma.cartItem.count({ where: { cart: { userId: A } } })).toBe(1);
    expect((await prisma.cartItem.findUniqueOrThrow({ where: { id: itemB } })).quantity).toBe(1);
  });
});

describe("user A and the data of user B", () => {
  it("A cannot read, change or remove B's line by sending B's itemId; B stays unchanged", async () => {
    const before = await allLines();
    const asA = cartFor(headersA);

    expect(await asA.setQuantity(itemB, 9)).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await asA.removeItem(itemB)).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await asA.setQuantity(itemB, 9)).toEqual(await asA.setQuantity(987_654, 9)); // same answer as a missing id
    expect((await asA.getMyCart())?.items).toEqual([]); // A's view never contains B's line

    expect(await allLines()).toEqual(before);
    expect((await cartFor(headersB).getMyCart())?.items.map((i) => i.quantity)).toEqual([1]);
  });
});

describe("no session, forged cookie, ended session", () => {
  async function expectRefusedWithoutChange(headers: Headers) {
    const before = await allLines();
    const cart = cartFor(headers);
    expect(await cart.getMyCart()).toBeNull();
    expect(await cart.addProduct(PRODUCT)).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    expect(await cart.setQuantity(itemB, 5)).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    expect(await cart.removeItem(itemB)).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    expect(await allLines()).toEqual(before);
  }

  it("refuses a request without any cookie", async () => {
    await expectRefusedWithoutChange(new Headers());
  });

  it("refuses a forged cookie (random value)", async () => {
    await expectRefusedWithoutChange(new Headers({ cookie: "better-auth.session_token=forged-token.forged-signature" }));
  });

  it("refuses a real token with a tampered signature", async () => {
    const { token } = await signedInHeaders(auth, A);
    await expectRefusedWithoutChange(new Headers({ cookie: `better-auth.session_token=${token}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA%3D` }));
  });

  it("refuses a session revoked in the database even with its valid signed cookie", async () => {
    const { headers, sessionId } = await signedInHeaders(auth, A);
    expect((await cartFor(headers).addProduct(PRODUCT)).ok).toBe(true);
    await prisma.session.delete({ where: { id: sessionId } }); // e.g. revoked from another device
    await expectRefusedWithoutChange(headers);
  });

  it("refuses an expired session", async () => {
    const { headers, sessionId } = await signedInHeaders(auth, A);
    await prisma.session.update({ where: { id: sessionId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expectRefusedWithoutChange(headers);
  });

  it("refuses the session after sign-out; the cart data survives and returns on the next sign-in", async () => {
    const { headers } = await signedInHeaders(auth, A);
    await cartFor(headers).addProduct(PRODUCT);
    await auth.api.signOut({ headers });
    await expectRefusedWithoutChange(headers);

    const again = (await signedInHeaders(auth, A)).headers;
    expect((await cartFor(again).getMyCart())?.items.map((i) => i.quantity)).toEqual([1]);
  });
});

describe("failures are controlled", () => {
  it("rejects bad input from the session holder without touching the data", async () => {
    const before = await allLines();
    const asB = cartFor(headersB);
    for (const quantity of [0, -1, 1.5, 100, "abc"]) {
      expect(await asB.setQuantity(itemB, quantity)).toMatchObject({ ok: false, code: "INVALID_INPUT", field: "quantity" });
    }
    expect(await asB.addProduct("not-a-number")).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    expect(await allLines()).toEqual(before);
  });

  it("reports a database outage as SERVER_ERROR (never success) and a read failure as an exception", async () => {
    const { createPrismaClient } = await import("@/lib/prisma/create-client");
    const offline = createPrismaClient("postgresql://shop:secret@127.0.0.1:1/computer_shop_test");
    const broken = createProtectedCart({ db: () => offline, getSessionUserId: async () => A });
    const original = console.error;
    console.error = () => {}; // the expected server log entry would clutter the test output
    try {
      expect(await broken.addProduct(PRODUCT)).toMatchObject({ ok: false, code: "SERVER_ERROR" });
      await expect(broken.getMyCart()).rejects.toThrow(); // not an empty cart
    } finally {
      console.error = original;
      await offline.$disconnect();
    }
  });
});
