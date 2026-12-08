import { describe, expect, it } from "vitest";
import { parseCartItemIdInput, parseProductIdInput, parseQuantityInput } from "@/lib/cart/cart-input";
import { formatPrice } from "@/lib/format";

describe("parseQuantityInput", () => {
  it.each([1, "1", 50, "99", 99])("accepts %j", (raw) => {
    expect(parseQuantityInput(raw)).toEqual({ ok: true, value: Number(raw) });
  });

  it.each([
    [0, "co najmniej 1"],
    ["0", "co najmniej 1"],
    [-1, "ujemna"],
    ["-5", "ujemna"],
    [100, "Maksymalnie 99"],
    ["1000", "Maksymalnie 99"],
    [1.5, "całkowitą"],
    ["1.5", "całkowitą"],
    ["1e2", "całkowitą"],
    ["2abc", "całkowitą"],
    [" 2", "całkowitą"],
    [Number.NaN, "całkowitą"],
    [Number.MAX_SAFE_INTEGER + 1, "całkowitą"],
    [true, "całkowitą"],
    [{}, "całkowitą"],
    ["", "Podaj ilość"],
    [undefined, "Podaj ilość"],
  ])("rejects %j", (raw, message) => {
    const result = parseQuantityInput(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain(message);
  });
});

describe("id parsing", () => {
  it("accepts product ids in the Lab 06 range as number or text", () => {
    expect(parseProductIdInput(5)).toBe(5);
    expect(parseProductIdInput("2147483647")).toBe(2147483647);
  });

  it.each([0, -1, 2147483648, 1.5, "01", "5abc", "", null, [5], { id: 5 }])("rejects product id %j", (raw) => {
    expect(parseProductIdInput(raw)).toBeNull();
  });

  it("validates cart item ids by the INTEGER (SERIAL) type of CartItem.id", () => {
    expect(parseCartItemIdInput("12")).toBe(12);
    expect(parseCartItemIdInput(2147483648)).toBeNull();
    expect(parseCartItemIdInput("0")).toBeNull();
    expect(parseCartItemIdInput("abc")).toBeNull();
  });
});

describe("formatPrice", () => {
  it("formats numbers and bigint totals exactly", () => {
    expect(formatPrice(129999)).toBe(formatPrice(129999n));
    expect(formatPrice(5)).toMatch(/^0,05\s?zł$/);
    // Max int4 price x 99 - beyond int4, formatted without floating point loss.
    expect(formatPrice(212_600_881_053n).replace(/\s/g, "")).toBe("2126008810,53zł");
  });
});
