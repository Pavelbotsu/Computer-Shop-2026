import { describe, expect, it } from "vitest";
import { parseCatalogPath } from "@/lib/products/catalog-path";

describe("parseCatalogPath", () => {
  it("treats a missing or empty slug as the /catalog root", () => {
    expect(parseCatalogPath(undefined)).toEqual({ kind: "root" });
    expect(parseCatalogPath([])).toEqual({ kind: "root" });
  });

  it("accepts a category", () => {
    expect(parseCatalogPath(["gpu"])).toEqual({ kind: "category", type: "gpu" });
  });

  it("accepts a product in a category", () => {
    expect(parseCatalogPath(["disk", "42"])).toEqual({ kind: "product", type: "disk", id: 42 });
  });

  it.each([
    [["psu"]],
    [["GPU"]],
    [["all"]],
    [["gpu", "abc"]],
    [["gpu", "01"]],
    [["gpu", "0"]],
    [["gpu", "2147483648"]],
    [["gpu", "42", "extra"]],
    [["42"]],
  ])("rejects %j", (slug) => {
    expect(parseCatalogPath(slug)).toBeNull();
  });
});
