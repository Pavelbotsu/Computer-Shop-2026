import { describe, expect, it } from "vitest";
import {
  catalogHref,
  DEFAULT_CATALOG_SETTINGS,
  describeIssue,
  parseCatalogSearchParams,
  toProductCriteria,
  type SearchParamsRecord,
} from "@/lib/products/catalog-params";

const parse = (params: SearchParamsRecord) => parseCatalogSearchParams(params);

describe("parseCatalogSearchParams", () => {
  it("accepts a valid combination of all three parameters", () => {
    expect(parse({ type: "gpu", stock: "available", sort: "newest" })).toEqual({
      settings: { type: "gpu", stock: "available", sort: "newest" },
      issues: [],
    });
  });

  it("uses defaults for missing parameters without a message", () => {
    expect(parse({})).toEqual({ settings: DEFAULT_CATALOG_SETTINGS, issues: [] });
    expect(parse({ stock: "unavailable" })).toEqual({
      settings: { type: "all", stock: "unavailable", sort: "name" },
      issues: [],
    });
  });

  it("accepts the explicit default values", () => {
    expect(parse({ type: "all", stock: "all", sort: "name" }).issues).toEqual([]);
  });

  it("replaces an unknown value with the default and reports it, keeping other criteria", () => {
    const result = parse({ type: "psu", sort: "newest" });
    expect(result.settings).toEqual({ type: "all", stock: "all", sort: "newest" });
    expect(result.issues).toEqual([{ param: "type", reason: "unknown", received: ["psu"] }]);
  });

  it("treats values as case-sensitive", () => {
    expect(parse({ type: "GPU" }).issues).toEqual([{ param: "type", reason: "unknown", received: ["GPU"] }]);
  });

  it("replaces an empty value with the default and reports it", () => {
    const result = parse({ stock: "", type: "ram" });
    expect(result.settings).toEqual({ type: "ram", stock: "all", sort: "name" });
    expect(result.issues).toEqual([{ param: "stock", reason: "empty", received: [""] }]);
  });

  it("handles a repeated key like ?type=gpu&type=cpu&sort=newest", () => {
    const result = parse({ type: ["gpu", "cpu"], sort: "newest" });
    expect(result.settings).toEqual({ type: "all", stock: "all", sort: "newest" });
    expect(result.issues).toEqual([{ param: "type", reason: "repeated", received: ["gpu", "cpu"] }]);
  });

  it("treats a repeated key as ambiguous even with equal values", () => {
    expect(parse({ sort: ["newest", "newest"] }).settings.sort).toBe("name");
  });

  it("reports several bad parameters at once", () => {
    const result = parse({ type: "x", stock: ["a", "b"], sort: "" });
    expect(result.settings).toEqual(DEFAULT_CATALOG_SETTINGS);
    expect(result.issues.map((issue) => issue.reason)).toEqual(["unknown", "repeated", "empty"]);
  });

  it("ignores unknown parameter names", () => {
    expect(parse({ page: "2", utm_source: "x", type: "disk" })).toEqual({
      settings: { type: "disk", stock: "all", sort: "name" },
      issues: [],
    });
  });

  it("does not mutate the input object", () => {
    const input: SearchParamsRecord = { type: ["gpu", "cpu"], sort: "newest" };
    const before = JSON.stringify(input);
    parse(input);
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe("toProductCriteria", () => {
  it("maps 'all' categories to no type filter", () => {
    expect(toProductCriteria(DEFAULT_CATALOG_SETTINGS)).toEqual({ type: undefined, stock: "all", sort: "name" });
    expect(toProductCriteria({ type: "cpu", stock: "unavailable", sort: "newest" })).toEqual({
      type: "cpu",
      stock: "unavailable",
      sort: "newest",
    });
  });
});

describe("catalogHref", () => {
  it("leaves default values out of the URL", () => {
    expect(catalogHref(DEFAULT_CATALOG_SETTINGS)).toBe("/product-list");
    expect(catalogHref({ type: "gpu", stock: "available", sort: "newest" })).toBe(
      "/product-list?type=gpu&stock=available&sort=newest",
    );
    expect(catalogHref({ type: "all", stock: "all", sort: "newest" })).toBe("/product-list?sort=newest");
  });
});

describe("describeIssue", () => {
  it("names the parameter and the default that was used", () => {
    expect(describeIssue({ param: "type", reason: "repeated", received: ["gpu", "cpu"] })).toBe(
      "Pominięto błędne ustawienie kategorii (parametr „type” podano 2 razy) — użyto wartości domyślnej: wszystkie kategorie.",
    );
  });
});
