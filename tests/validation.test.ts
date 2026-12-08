import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCT_TYPES } from "@/lib/products/types";
import { isUtcTimestamp, ProductValidationError, validateProducts } from "@/lib/products/validation";
import { product } from "./fixtures";

function expectRejected(data: unknown, fragment: string) {
  let caught: unknown;
  try {
    validateProducts(data);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ProductValidationError);
  expect((caught as ProductValidationError).issues.join("\n")).toContain(fragment);
}

describe("validateProducts", () => {
  it("accepts valid products", () => {
    expect(validateProducts([product({ id: 1 }), product({ id: 2, type: "disk" })])).toHaveLength(2);
  });

  it("accepts boundary values", () => {
    expect(() =>
      validateProducts([product({ id: 2147483647, price: 0, amount: 2147483647, date: "9999-12-31T23:59:59.999Z" })]),
    ).not.toThrow();
  });

  it("rejects a root that is not an array", () => {
    expectRejected({ id: 1 }, "root");
  });

  it("rejects a duplicate id", () => {
    expectRejected([product({ id: 1 }), product({ id: 1 })], "duplicate id");
  });

  it("rejects a duplicate code", () => {
    expectRejected([product({ id: 1, code: "AAAAA11111" }), product({ id: 2, code: "AAAAA11111" })], "duplicate code");
  });

  it("rejects a negative price", () => {
    expectRejected([product({ id: 1, price: -1 })], ".price");
  });

  it.each(["id", "price", "amount"] as const)("rejects 2147483648 in %s", (field) => {
    expectRejected([product({ id: 1, [field]: 2147483648 })], `.${field}`);
  });

  it("rejects fractions, unsafe integers, strings and id 0", () => {
    expectRejected([product({ id: 1, price: 99.5 })], ".price");
    expectRejected([product({ id: 1, amount: Number.MAX_SAFE_INTEGER + 2 })], ".amount");
    expectRejected([{ ...product({ id: 1 }), id: "1" }], ".id");
    expectRejected([product({ id: 0 })], ".id");
  });

  it.each([
    "2026-02-30T10:00:00.000Z",
    "2026-13-01T10:00:00.000Z",
    "2026-10-01T24:00:00.000Z",
    "2026-10-01T10:00:00Z",
    "2026-10-01T10:00:00.000+01:00",
    "2026-10-01",
    "0000-01-01T00:00:00.000Z",
    "1 October 2026",
  ])("rejects invalid date %s", (date) => {
    expectRejected([product({ id: 1, date })], ".date");
  });

  it("rejects bad codes", () => {
    expectRejected([product({ id: 1, code: "abcde12345" })], ".code");
    expectRejected([product({ id: 1, code: "ABCDE1234" })], ".code");
  });

  it("rejects blank names, U+0000 and lone surrogates", () => {
    expectRejected([product({ id: 1, name: "  " })], ".name");
    expectRejected([product({ id: 1, name: "x\u0000y" })], ".name");
    expectRejected([product({ id: 1, name: "x\uDC00" })], ".name");
    expectRejected([product({ id: 1, description: "\u0000" })], ".description");
  });

  it("rejects unknown type, remote image and extra fields", () => {
    expectRejected([{ ...product({ id: 1 }), type: "psu" }], ".type");
    expectRejected([product({ id: 1, image: "https://example.com/a.webp" })], ".image");
    expectRejected([{ ...product({ id: 1 }), discount: 5 }], "unknown field");
  });

  it("returns new objects and leaves the input untouched", () => {
    const input = [product({ id: 1 })];
    const before = JSON.stringify(input);
    const output = validateProducts(input);
    expect(output[0]).not.toBe(input[0]);
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe("isUtcTimestamp", () => {
  it("handles leap years and the year range", () => {
    expect(isUtcTimestamp("2024-02-29T00:00:00.000Z")).toBe(true);
    expect(isUtcTimestamp("2025-02-29T00:00:00.000Z")).toBe(false);
    expect(isUtcTimestamp("0001-01-01T00:00:00.000Z")).toBe(true);
    expect(isUtcTimestamp("9999-12-31T23:59:59.999Z")).toBe(true);
  });
});

describe("data/products.json", () => {
  const data = validateProducts(JSON.parse(readFileSync("data/products.json", "utf8")));

  it("has 100 valid products", () => {
    expect(data).toHaveLength(100);
  });

  it("covers all categories and contains zero stock", () => {
    for (const type of PRODUCT_TYPES) expect(data.some((p) => p.type === type)).toBe(true);
    for (const type of ["gpu", "ram", "disk"] as const) {
      expect(data.some((p) => p.type === type && p.amount === 0)).toBe(true);
    }
  });

  it("has every CPU in stock, so cpu + unavailable is an empty combination (Lab 07)", () => {
    expect(data.filter((p) => p.type === "cpu" && p.amount === 0)).toEqual([]);
  });

  it("points every image URL at an existing file in public/", () => {
    for (const image of new Set(data.map((p) => p.image))) {
      expect(existsSync(`public${image}`), image).toBe(true);
    }
  });

  it("has Polish letters, mixed case and identical names with different ids", () => {
    expect(data.some((p) => /[ąćęłńóśźż]/i.test(p.name.normalize("NFC")))).toBe(true);
    expect(data.some((p) => p.name === p.name.toUpperCase())).toBe(true);
    expect(data.some((p) => p.name === p.name.toLowerCase())).toBe(true);
    const names = data.map((p) => p.name);
    expect(new Set(names).size).toBeLessThan(names.length);
  });
});
