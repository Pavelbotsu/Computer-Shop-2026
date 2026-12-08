import { describe, expect, it } from "vitest";
import { parseProductCriteria } from "@/lib/products/criteria";

const parse = (query: string) => parseProductCriteria(new URLSearchParams(query));

describe("parseProductCriteria", () => {
  it("accepts an empty query (defaults)", () => {
    expect(parse("")).toEqual({ ok: true, criteria: {} });
  });

  it("accepts all valid parameters", () => {
    expect(parse("type=ram&stock=unavailable&sort=newest")).toEqual({
      ok: true,
      criteria: { type: "ram", stock: "unavailable", sort: "newest" },
    });
  });

  it.each(["type=psu", "type=CPU", "type=", "stock=none", "sort=price", "page=2", "type=cpu&type=gpu"])(
    "rejects %s",
    (query) => {
      const result = parse(query);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.length).toBeGreaterThan(0);
    },
  );
});
