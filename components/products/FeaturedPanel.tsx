import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { formatPrice } from "@/lib/format";
import { productImageAlt } from "@/lib/products/images";
import { getFeaturedProducts } from "@/lib/products/featured";
import { productRepository } from "@/lib/products/repository";
import { PRODUCT_TYPE_LABELS } from "@/lib/products/types";

// Server Component rendered by the @featured slot. Reads the same repository as the catalog,
// on every request (stock changes affect which products are recommended).
export default async function FeaturedPanel() {
  await connection();
  const products = await getFeaturedProducts(productRepository);

  return (
    <section className="featured" aria-labelledby="featured-title">
      <h2 id="featured-title">Polecane</h2>
      <p className="muted featured-rule">Najnowsze dostępne produkty</p>
      {products.length === 0 ? (
        <p>Brak polecanych produktów.</p>
      ) : (
        <ol className="featured-list list-none pl-0">
          {products.map((product) => (
            <li key={product.id} className="flex items-center gap-3">
              <Image
                src={product.image}
                alt={productImageAlt(product)}
                width={56}
                height={56}
                className="size-14 flex-none rounded-md border border-border bg-white object-cover"
              />
              <div className="min-w-0">
                <Link href={`/product-list/${product.id}`}>{product.name}</Link>
                <span className="muted">
                  {PRODUCT_TYPE_LABELS[product.type]} · {formatPrice(product.price)}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
