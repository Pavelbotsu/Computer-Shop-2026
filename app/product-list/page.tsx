import type { Metadata } from "next";
import { connection } from "next/server";
import ProductList from "@/components/products/ProductList";
import { productRepository } from "@/lib/products/repository";

export const metadata: Metadata = { title: "Katalog produktów" };

// Server Component: the repository call runs only on the server.
// The browser receives HTML + RSC payload; the only client props are the
// description strings passed to DescriptionToggle.
export default async function ProductListPage() {
  // Render at request time: data is read per request and a repository failure
  // is handled by error.tsx instead of breaking the static prerender in `next build`.
  await connection();
  const products = await productRepository.getProducts({ sort: "name" });

  return (
    <>
      <h1>Katalog produktów</h1>
      <p className="muted">
        Sortowanie: według nazwy (rosnąco). Liczba produktów: {products.length}.
      </p>
      <ProductList products={products} />
    </>
  );
}
