import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ProductList from "@/components/products/ProductList";

describe("ProductList", () => {
  it("shows a plain message for an empty catalog instead of throwing", () => {
    const html = renderToStaticMarkup(<ProductList products={[]} />);
    expect(html).toContain('role="status"');
    expect(html).toContain("Brak produktów do wyświetlenia.");
  });
});
