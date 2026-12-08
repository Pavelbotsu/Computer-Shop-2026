import { describe, expect, it } from "vitest";
import { linkState } from "@/lib/navigation";

describe("linkState", () => {
  it("matches the home page exactly", () => {
    expect(linkState("/", "/")).toBe("page");
    expect(linkState("/product-list", "/")).toBeNull();
    expect(linkState("/about", "/")).toBeNull();
  });

  it("marks the catalog as the current page", () => {
    expect(linkState("/product-list", "/product-list")).toBe("page");
    expect(linkState("/product-list/", "/product-list")).toBe("page");
  });

  it("keeps the catalog section active on a product page", () => {
    expect(linkState("/product-list/7", "/product-list")).toBe("section");
    expect(linkState("/product-list/7/image", "/product-list")).toBe("section");
  });

  it("does not match paths that only start with the same letters", () => {
    expect(linkState("/product-listing", "/product-list")).toBeNull();
    expect(linkState("/product-list-old/1", "/product-list")).toBeNull();
    expect(linkState("/basket2", "/basket")).toBeNull();
  });

  it("returns null for unrelated pages", () => {
    expect(linkState("/about", "/basket")).toBeNull();
  });
});
