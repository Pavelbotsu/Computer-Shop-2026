import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { formatDate, formatPrice } from "@/lib/format";
import { productImageAlt } from "@/lib/products/images";
import { parseProductId } from "@/lib/products/product-id";
import { productRepository } from "@/lib/products/repository";
import { PRODUCT_TYPE_LABELS } from "@/lib/products/types";

// One read per request, shared by generateMetadata and the page (React cache dedupes the call).
// null  → invalid id format/range or unknown id (→ notFound()).
// throw → repository failure; it is NOT turned into null, so error.tsx handles it.
const loadProduct = cache(async (rawId: string) => {
  const id = parseProductId(rawId);
  if (id === null) return null;
  return productRepository.getProductById(id);
});

export async function generateMetadata({ params }: PageProps<"/product-list/[id]">): Promise<Metadata> {
  const { id } = await params;
  const product = await loadProduct(id);
  if (!product) return { title: "Nie znaleziono produktu" };
  return {
    title: product.name,
    description: `${PRODUCT_TYPE_LABELS[product.type]} — ${formatPrice(product.price)}. ${product.description}`,
  };
}

export default async function ProductPage({ params }: PageProps<"/product-list/[id]">) {
  const { id } = await params;
  const product = await loadProduct(id);
  if (!product) notFound();

  const inStock = product.amount > 0;
  const category = PRODUCT_TYPE_LABELS[product.type];

  return (
    <article className="product-details" aria-labelledby="product-title">
      <p>
        <Link href="/product-list">← Wróć do katalogu</Link>
      </p>
      <div className="product-details-grid">
        <Image
          src={product.image}
          alt={productImageAlt(product)}
          width={400}
          height={400}
          sizes="(max-width: 40rem) 100vw, 320px"
          className="product-details-image"
          priority
        />
        <div>
          <h1 id="product-title">{product.name}</h1>
          <dl className="details-list">
            <div>
              <dt>Kod</dt>
              <dd>
                <code>{product.code}</code>
              </dd>
            </div>
            <div>
              <dt>Kategoria</dt>
              <dd>{category}</dd>
            </div>
            <div>
              <dt>Cena</dt>
              <dd className="details-price">{formatPrice(product.price)}</dd>
            </div>
            <div>
              <dt>Stan magazynowy</dt>
              <dd className={inStock ? "in-stock" : "out-of-stock"}>
                {inStock ? `dostępny — ${product.amount} szt.` : "niedostępny — 0 szt."}
              </dd>
            </div>
            <div>
              <dt>Data dodania</dt>
              <dd>
                <time dateTime={product.date}>{formatDate(product.date)}</time>
              </dd>
            </div>
          </dl>
          <h2>Opis</h2>
          <p>{product.description}</p>
        </div>
      </div>
    </article>
  );
}
