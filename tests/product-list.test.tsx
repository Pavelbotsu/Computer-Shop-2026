import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ProductList from "@/components/products/ProductList";

// Product cards contain the "add to cart" form. In Next.js a client component receives only a
// reference to a Server Action; here the module would load the real auth/database stack, which a
// view test does not need.
vi.mock("@/lib/cart/actions", () => ({ addToCartAction: async () => ({ status: "idle", message: "", at: 0 }) }));

describe("ProductList", () => {
  it("shows a plain message for an empty catalog instead of throwing", () => {
    const html = renderToStaticMarkup(<ProductList products={[]} />);
    expect(html).toContain('role="status"');
    expect(html).toContain("Brak produktów do wyświetlenia.");
  });
});
