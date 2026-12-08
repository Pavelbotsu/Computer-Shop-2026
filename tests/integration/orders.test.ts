// Extension "order history": snapshots survive price changes and product deletion.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createOrderWithSnapshot } from "@/lib/orders/order-snapshot";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog } from "@/prisma/seed-catalog";
import { DEMO_ORDERS, DEMO_USER, seedDemoAccount, seedDemoOrders } from "@/prisma/seed-demo";
import { createTestClient, databaseRejection, truncateCatalog } from "./test-database";

const prisma = createTestClient();
const products = validateProducts(JSON.parse(readFileSync("data/products.json", "utf8")));
const priceOf = (id: number) => products.find((p) => p.id === id)!.price;

/** Order values as stored: number, status, total and every snapshot line. */
async function orderValues() {
  const orders = await prisma.order.findMany({ orderBy: { number: "asc" }, include: { items: { orderBy: { productCode: "asc" } } } });
  return orders.map((order) => ({
    number: order.number,
    status: order.status,
    total: order.totalGrosze,
    items: order.items.map(({ productCode, productName, unitPrice, quantity, lineTotal }) => ({
      productCode,
      productName,
      unitPrice,
      quantity,
      lineTotal,
    })),
  }));
}

beforeAll(async () => {
  await truncateCatalog(prisma);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "user" CASCADE`);
  await seedCatalog(prisma, products);
  await seedDemoAccount(prisma);
});
afterAll(() => prisma.$disconnect());

describe("demo orders", () => {
  it("creates the deterministic demo orders once; a second seed creates none", async () => {
    expect(await seedDemoOrders(prisma)).toBe(DEMO_ORDERS.length);
    expect(await seedDemoOrders(prisma)).toBe(0);
    expect(await prisma.order.count()).toBe(DEMO_ORDERS.length);

    const first = (await orderValues())[0];
    expect(first.number).toBe(DEMO_ORDERS[0].number);
    expect(first.total).toBe(BigInt(priceOf(5)) * 1n + BigInt(priceOf(3)) * 2n);
  });

  it("stores a total equal to the sum of its snapshot lines", async () => {
    for (const order of await orderValues()) {
      expect(order.total).toBe(order.items.reduce((sum, item) => sum + item.lineTotal, 0n));
    }
  });

  it("keeps order values when the current product price changes", async () => {
    const before = await orderValues();
    await prisma.product.update({ where: { id: 5 }, data: { price: priceOf(5) * 3 } });
    await prisma.product.update({ where: { id: 30 }, data: { price: 1 } });

    expect(await orderValues()).toEqual(before);

    // A new order uses the NEW price - only the history is frozen.
    const fresh = await createOrderWithSnapshot(prisma, {
      number: "ZAM-2026-000099",
      userId: DEMO_USER.id,
      status: "PENDING",
      placedAt: new Date("2026-11-01T10:00:00.000Z"),
      lines: [{ productId: 5, quantity: 1 }],
    });
    expect(fresh.items[0].unitPrice).toBe(priceOf(5) * 3);
  });

  it("keeps the history line when the product is deleted (ON DELETE SET NULL)", async () => {
    const before = await orderValues();
    // Product 12 appears only in order ZAM-2026-000004 (not in any cart).
    await prisma.product.delete({ where: { id: 12 } });

    expect(await orderValues()).toEqual(before);
    const line = await prisma.orderItem.findFirstOrThrow({ where: { productCode: products.find((p) => p.id === 12)!.code } });
    expect(line.productId).toBeNull();
  });

  it("blocks deleting a user who has orders (ON DELETE RESTRICT)", async () => {
    const rejection = await databaseRejection(prisma.user.delete({ where: { id: DEMO_USER.id } }));
    expect(rejection.sqlState).toBe("23503");
  });
});

describe("order constraints (validator bypassed)", () => {
  async function orderId() {
    return (await prisma.order.findFirstOrThrow({ where: { number: DEMO_ORDERS[1].number } })).id;
  }

  it.each([
    ["zero quantity", { quantity: 0, lineTotal: 0n }, "order_item_quantity_positive"],
    ["negative unit price", { unitPrice: -1, lineTotal: -1n }, "order_item_unit_price_nonnegative"],
    ["line total that does not match", { lineTotal: 1n }, "order_item_line_total_matches"],
  ] as const)("rejects %s", async (_label, overrides, constraint) => {
    // A valid line; each case overrides exactly the fields it breaks.
    const validLine = {
      orderId: await orderId(),
      productCode: "ZZZZZZZZZ9",
      productName: "Test",
      unitPrice: 100,
      quantity: 1,
      lineTotal: 100n,
    };
    const rejection = await databaseRejection(prisma.orderItem.create({ data: { ...validLine, ...overrides } }));
    expect(rejection.sqlState).toBe("23514");
    expect(rejection.message).toContain(constraint);
  });

  it("rejects a duplicate order number and an invalid status", async () => {
    const duplicate = databaseRejection(
      prisma.order.create({
        data: { number: DEMO_ORDERS[0].number, userId: DEMO_USER.id, totalGrosze: 0n, placedAt: new Date() },
      }),
    );
    expect((await duplicate).sqlState).toBe("23505");
    // Enum type: a status outside the list cannot be stored even through raw SQL.
    await expect(
      prisma.$executeRawUnsafe(`UPDATE "Order" SET "status" = 'LOST' WHERE "number" = '${DEMO_ORDERS[0].number}'`),
    ).rejects.toThrow();
  });
});
