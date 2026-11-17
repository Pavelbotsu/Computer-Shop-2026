import { describe, expect, it } from "vitest";
import { parseProductId } from "@/lib/products/product-id";

describe("parseProductId", () => {
  it.each([
    ["1", 1],
    ["7", 7],
    ["100", 100],
    ["2147483647", 2147483647],
  ])("accepts %s", (raw, expected) => {
    expect(parseProductId(raw)).toBe(expected);
  });

  it.each([
    "abc",
    "12abc",
    "0",
    "-1",
    "+1",
    "01",
    "007",
    "1.0",
    "1e3",
    " 1",
    "1 ",
    "",
    "0x10",
    "2147483648",
    "9007199254740993",
    "99999999999999999999",
    "١٢", // Arabic-Indic digits are not ASCII digits
  ])("rejects %j", (raw) => {
    expect(parseProductId(raw)).toBeNull();
  });
});
