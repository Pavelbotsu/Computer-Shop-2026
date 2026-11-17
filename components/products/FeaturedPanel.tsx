import Link from "next/link";
import { formatPrice } from "@/lib/format";
import { getFeaturedProducts } from "@/lib/products/featured";
import { productRepository } from "@/lib/products/repository";
import { PRODUCT_TYPE_LABELS } from "@/lib/products/types";

// Server Component rendered by the @featured slot. Reads the same repository as the catalog.
export default async function FeaturedPanel() {
  const products = await getFeaturedProducts(productRepository);

  return (
    <section className="featured" aria-labelledby="featured-title">
      <h2 id="featured-title">Polecane</h2>
      <p className="muted featured-rule">Najnowsze dostępne produkty</p>
      {products.length === 0 ? (
        <p>Brak polecanych produktów.</p>
      ) : (
        <ol className="featured-list">
          {products.map((product) => (
            <li key={product.id}>
              <Link href={`/product-list/${product.id}`}>{product.name}</Link>
              <span className="muted">
                {PRODUCT_TYPE_LABELS[product.type]} · {formatPrice(product.price)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
