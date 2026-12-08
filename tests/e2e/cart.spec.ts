// Browser test of the cart (Lab 10 extension) on the production build: add, change quantity, remove,
// invalid input, refusal without a session and isolation between users. Every write is checked in
// the database, not only in the page.
import { expect, test, type Page } from "@playwright/test";
import { formatPrice } from "@/lib/format";
import { cartLines, createE2eClient, USERS } from "./support";

const prisma = createE2eClient();
test.afterAll(() => prisma.$disconnect());

/** An in-stock product with room for the quantity tests (stock >= 5). */
async function productInStock() {
  return prisma.product.findFirstOrThrow({ where: { amount: { gte: 5 } }, orderBy: { id: "asc" }, select: { id: true, name: true, price: true, amount: true } });
}

async function addFromProductPage(page: Page, productId: number) {
  await page.goto(`/product-list/${productId}`);
  const response = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"]);
  await page.getByRole("button", { name: "Dodaj do koszyka" }).click();
  await (await response).finished();
  return page.locator("form.add-to-cart [role=status]").first();
}

test.describe("without a session", () => {
  test("the basket asks to sign in and adding is refused without any write", async ({ page }) => {
    const product = await productInStock();
    const before = await prisma.cartItem.count();

    await page.goto("/basket");
    await expect(page.getByText("Koszyk jest dostępny po zalogowaniu.")).toBeVisible();

    const status = await addFromProductPage(page, product.id);
    await expect(status).toContainText("Zaloguj się, aby korzystać z koszyka.");
    expect(await prisma.cartItem.count()).toBe(before);
  });
});

test.describe("user A", () => {
  test.use({ storageState: USERS.a.state });

  test("adds, changes the quantity and removes a line; totals come from server prices", async ({ page }) => {
    const product = await productInStock();
    await prisma.cartItem.deleteMany({ where: { cart: { userId: USERS.a.id } } });

    await page.goto("/basket");
    await expect(page.getByText("Twój koszyk jest pusty.")).toBeVisible();

    await expect(await addFromProductPage(page, product.id)).toContainText("Dodano do koszyka.");
    await expect(await addFromProductPage(page, product.id)).toContainText("Dodano do koszyka.");
    expect(await cartLines(prisma, USERS.a.id)).toMatchObject([{ productId: product.id, quantity: 2 }]);

    await page.goto("/basket");
    const line = page.locator("main li").filter({ hasText: product.name });
    await expect(line.getByLabel(/Ilość/)).toHaveValue("2");
    await expect(page.getByText(`Suma: ${formatPrice(product.price * 2)}`)).toBeVisible();

    await line.getByLabel(/Ilość/).fill("3");
    await line.getByRole("button", { name: "Zmień" }).click();
    await expect(line.getByLabel(/Ilość/)).toHaveValue("3");
    await expect(page.getByText(`Suma: ${formatPrice(product.price * 3)}`)).toBeVisible();
    expect(await cartLines(prisma, USERS.a.id)).toMatchObject([{ quantity: 3 }]);

    await line.getByRole("button", { name: "Usuń" }).click();
    await expect(page.getByText("Twój koszyk jest pusty.")).toBeVisible();
    expect(await cartLines(prisma, USERS.a.id)).toEqual([]);
  });

  test("invalid quantities show a field error and leave the database unchanged", async ({ page }) => {
    const product = await productInStock();
    await prisma.cartItem.deleteMany({ where: { cart: { userId: USERS.a.id } } });
    await addFromProductPage(page, product.id);

    await page.goto("/basket");
    const line = page.locator("main li").filter({ hasText: product.name });
    const field = line.getByLabel(/Ilość/);
    for (const [value, message] of [
      ["0", "co najmniej 1"],
      ["-2", "nie może być ujemna"],
      ["100", "Maksymalnie 99"],
      [String(product.amount + 1), `tylko ${product.amount} szt.`],
    ] as const) {
      await field.fill(value);
      await line.getByRole("button", { name: "Zmień" }).click();
      await expect(line.getByRole("alert")).toContainText(message);
      await expect(field).toHaveAttribute("aria-invalid", "true");
      expect(await cartLines(prisma, USERS.a.id)).toMatchObject([{ quantity: 1 }]);
    }
  });

  test("a tampered itemId pointing at B's line is refused and B's line stays unchanged", async ({ page }) => {
    const product = await productInStock();
    await prisma.cartItem.deleteMany({ where: { cart: { userId: { in: [USERS.a.id, USERS.b.id] } } } });
    const bCart = await prisma.cart.upsert({ where: { userId: USERS.b.id }, create: { userId: USERS.b.id }, update: {} });
    const bLine = await prisma.cartItem.create({ data: { cartId: bCart.id, productId: product.id, quantity: 2 } });
    await addFromProductPage(page, product.id);

    await page.goto("/basket");
    const line = page.locator("main li").filter({ hasText: product.name });
    // What an attacker does in DevTools: rewrite the hidden field of both forms of A's own line.
    await line.locator('input[type=hidden][name="itemId"]').evaluateAll((inputs, id) => inputs.forEach((i) => ((i as HTMLInputElement).value = String(id))), bLine.id);

    await line.getByLabel(/Ilość/).fill("5");
    await line.getByRole("button", { name: "Zmień" }).click();
    await expect(line.getByRole("alert").first()).toHaveText("Nie znaleziono tej pozycji w Twoim koszyku.");
    await line.getByRole("button", { name: "Usuń" }).click();
    await expect(line.getByRole("alert").last()).toHaveText("Nie znaleziono tej pozycji w Twoim koszyku.");

    expect(await cartLines(prisma, USERS.b.id)).toEqual([{ id: bLine.id, productId: product.id, quantity: 2 }]);
  });

  test("after the session is revoked in the database the same cookie can no longer write", async ({ page }) => {
    const product = await productInStock();
    await page.goto("/basket");
    await expect(page.getByRole("heading", { name: "Koszyk" })).toBeVisible();

    const revoked = await prisma.session.deleteMany({ where: { userId: USERS.a.id } });
    expect(revoked.count).toBeGreaterThan(0);
    const before = await cartLines(prisma, USERS.a.id);

    await expect(await addFromProductPage(page, product.id)).toContainText("Zaloguj się, aby korzystać z koszyka.");
    expect(await cartLines(prisma, USERS.a.id)).toEqual(before);
  });
});
