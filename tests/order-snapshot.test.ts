import { describe, expect, it } from "vitest";
import { buildOrderSnapshot, OrderSnapshotError } from "@/lib/orders/order-snapshot";

const products = [
  { id: 1, code: "AAAAAAAAA1", name: "Procesor", price: 92_700 },
  { id: 2, code: "BBBBBBBBB2", name: "Karta", price: 2_147_483_647 }, // max int4 price
];

describe("buildOrderSnapshot", () => {
  it("copies code, name and unit price and computes exact totals in grosze", () => {
    const { items, totalGrosze } = buildOrderSnapshot(products, [
      { productId: 1, quantity: 2 },
      { productId: 2, quantity: 1 },
    ]);
    expect(items[0]).toEqual({
      productId: 1,
      productCode: "AAAAAAAAA1",
      productName: "Procesor",
      unitPrice: 92_700,
      quantity: 2,
      lineTotal: 185_400n,
    });
    expect(totalGrosze).toBe(185_400n + 2_147_483_647n);
  });

  it("does not overflow: max int4 price x 99 needs more than int4", () => {
    const { totalGrosze } = buildOrderSnapshot(products, [{ productId: 2, quantity: 99 }]);
    expect(totalGrosze).toBe(212_600_881_053n);
    expect(totalGrosze > 2_147_483_647n).toBe(true);
  });

  it.each([
    [[], "at least one line"],
    [[{ productId: 1, quantity: 0 }], "positive integer"],
    [[{ productId: 1, quantity: 1.5 }], "positive integer"],
    [[{ productId: 9, quantity: 1 }], "does not exist"],
    [[{ productId: 1, quantity: 1 }, { productId: 1, quantity: 2 }], "appears twice"],
  ])("rejects invalid lines %j", (lines, message) => {
    expect(() => buildOrderSnapshot(products, lines)).toThrow(OrderSnapshotError);
    expect(() => buildOrderSnapshot(products, lines)).toThrow(message);
  });

  it("does not mutate its input", () => {
    const lines = Object.freeze([Object.freeze({ productId: 1, quantity: 1 })]);
    const frozenProducts = Object.freeze(products.map((product) => Object.freeze({ ...product })));
    expect(() => buildOrderSnapshot(frozenProducts, lines)).not.toThrow();
  });
});
