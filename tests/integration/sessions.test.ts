// Sessions extension (Lab 09): signing out one device vs revoking all sessions, checked with the
// cart (a protected operation) on two "devices" of the same user - and why the cookie cache is off.
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { convertSetCookieToCookie } from "better-auth/test";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sharedAuthOptions } from "@/lib/auth-options";
import { createProtectedCart, sessionUserIdFromHeaders } from "@/lib/cart/protected-cart";
import { createTestAuth, signedInHeaders, TEST_AUTH_ENV } from "./test-auth";
import { createTestClient, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const auth = createTestAuth(prisma);
const USER = "user_devices";
const PRODUCT = 9301;

const cartFor = (headers: Headers) =>
  createProtectedCart({ db: () => prisma, getSessionUserId: () => sessionUserIdFromHeaders(auth, headers) });
const canUseCart = async (headers: Headers) => (await cartFor(headers).getMyCart()) !== null;

beforeAll(async () => {
  await truncateCatalog(prisma);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "user" CASCADE`);
  const category = await prisma.category.create({ data: { code: "cpu", name: "Procesor" } });
  await prisma.product.create({
    data: {
      id: PRODUCT, code: "DEVC009301", name: "Procesor testowy", nameSortKey: "procesor testowy", description: "Test sesji",
      price: 50_000, amount: 10, date: new Date("2026-11-01T00:00:00.000Z"), image: "/images/products/cpu.webp", categoryId: category.id,
    },
  });
  await prisma.user.create({ data: { id: USER, name: "Wiele urządzeń", email: "devices@example.com" } });
});
beforeEach(() => prisma.session.deleteMany());
afterAll(() => prisma.$disconnect());

describe("one user, two devices", () => {
  it("sign-out ends only the current session; the other device keeps working", async () => {
    const laptop = (await signedInHeaders(auth, USER)).headers;
    const phone = (await signedInHeaders(auth, USER)).headers;
    expect((await cartFor(laptop).addProduct(PRODUCT)).ok).toBe(true);

    await auth.api.signOut({ headers: laptop });

    expect(await canUseCart(laptop)).toBe(false);
    expect(await cartFor(laptop).addProduct(PRODUCT)).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    expect(await canUseCart(phone)).toBe(true);
    expect((await cartFor(phone).getMyCart())?.items.map((i) => i.quantity)).toEqual([1]);
  });

  it("revoking other sessions keeps this device and refuses the other one", async () => {
    const laptop = (await signedInHeaders(auth, USER)).headers;
    const phone = (await signedInHeaders(auth, USER)).headers;
    await auth.api.revokeOtherSessions({ headers: laptop });
    expect(await canUseCart(laptop)).toBe(true);
    expect(await canUseCart(phone)).toBe(false);
  });

  it("revoking all sessions refuses every device; the cart data itself is kept", async () => {
    const laptop = (await signedInHeaders(auth, USER)).headers;
    const phone = (await signedInHeaders(auth, USER)).headers;
    const linesBefore = await prisma.cartItem.count({ where: { cart: { userId: USER } } });

    await auth.api.revokeSessions({ headers: phone });

    expect(await canUseCart(laptop)).toBe(false);
    expect(await canUseCart(phone)).toBe(false);
    expect(await prisma.session.count({ where: { userId: USER } })).toBe(0);
    expect(await prisma.cartItem.count({ where: { cart: { userId: USER } } })).toBe(linesBefore);
  });

  it("lists sessions without exposing anything beyond what the view maps", async () => {
    const laptop = (await signedInHeaders(auth, USER)).headers;
    await signedInHeaders(auth, USER);
    const sessions = await auth.api.listSessions({ headers: laptop });
    expect(sessions).toHaveLength(2);
    // The API returns tokens - which is exactly why app/account/page.tsx maps them away.
    expect(sessions.every((s) => typeof s.token === "string")).toBe(true);
  });
});

describe("why session.cookieCache stays disabled", () => {
  it("with the cookie cache ON, a session deleted in the database is still accepted from the cache", async () => {
    const cachedAuth = betterAuth({
      ...sharedAuthOptions(TEST_AUTH_ENV),
      session: { cookieCache: { enabled: true, maxAge: 300 } },
      database: prismaAdapter(prisma, { provider: "postgresql" }),
      plugins: [testUtils()],
    });
    const ctx = await cachedAuth.$context;
    const login = await ctx.test.login({ userId: USER });

    // First request: the server answers with an extra signed "session_data" cache cookie.
    const first = await cachedAuth.api.getSession({ headers: login.headers, returnHeaders: true });
    const browserCookies = convertSetCookieToCookie(first.headers);
    const withCache = new Headers({ cookie: `${login.headers.get("cookie")}; ${browserCookies.get("cookie") ?? ""}` });
    expect(withCache.get("cookie")).toContain("session_data");

    await prisma.session.deleteMany({ where: { userId: USER } }); // revoked from another device

    // Cache ON: still "signed in" until the cache cookie expires (up to maxAge).
    expect(await cachedAuth.api.getSession({ headers: withCache })).not.toBeNull();
    // Cache OFF (the app's configuration): refused immediately.
    expect(await auth.api.getSession({ headers: withCache })).toBeNull();
  });
});
