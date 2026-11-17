import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate, formatPrice } from "@/lib/format";
import { productImageAlt } from "@/lib/products/images";
import { loadProduct } from "@/lib/products/load-product";
import { productRepository } from "@/lib/products/repository";
import { PRODUCT_TYPE_LABELS } from "@/lib/products/types";

// Extension "prerendering details": ids 1–10 are rendered to HTML during `next build`.
// dynamicParams = true (default, written explicitly): any other id is rendered on its first request
// and then served from the cache like the prerendered ones; invalid ids still go to notFound().
// With dynamicParams = false every id outside the list would be a 404 — wrong for 100 products.
// Lab 08 (database, data changes): remove generateStaticParams or render per request (e.g. connection()).
export const dynamicParams = true;

export async function generateStaticParams() {
  const products = await productRepository.getProducts({});
  return products.filter((product) => product.id <= 10).map((product) => ({ id: String(product.id) }));
}

// loadProduct: one read per request, shared by generateMetadata and the page (React cache()).
// null  → invalid id format/range or unknown id (→ notFound()).
// throw → repository failure; it is NOT turned into null, so error.tsx handles it.

export async function generateMetadata({ params }: PageProps<"/product-list/[id]">): Promise<Metadata> {
  const { id } = await params;
  const product = await loadProduct(id);
  if (!product) return { title: "Nie znaleziono produktu" };
  return {
    title: product.name,
    description: `${PRODUCT_TYPE_LABELS[product.type]} — ${formatPrice(product.price)}. ${product.description}`,
  };
}

// Tailwind CSS 4 utilities for the details list (Lab 07 extension).
const row = "flex flex-wrap gap-2 border-b border-border py-1.5";
const term = "min-w-36 text-muted";
const value = "m-0 [overflow-wrap:anywhere]";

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
      <div className="grid items-start gap-6 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        {/* Soft navigation to /product-list/<id>/image is intercepted by @modal/(.)[id]/image (modal);
            direct entry or refresh of that URL renders the full page [id]/image/page.tsx. */}
        <Link
          href={`/product-list/${product.id}/image`}
          className="image-link"
          aria-label={`Powiększ obraz: ${product.name}`}
        >
          <Image
            src={product.image}
            alt={productImageAlt(product)}
            width={400}
            height={400}
            sizes="(max-width: 40rem) 100vw, 320px"
            className="h-auto w-full rounded-lg border border-border bg-surface"
            priority
          />
          <span className="image-link-hint" aria-hidden="true">
            Powiększ
          </span>
        </Link>
        <div>
          <h1 id="product-title">{product.name}</h1>
          <dl className="mt-0 mb-4">
            <div className={row}>
              <dt className={term}>Kod</dt>
              <dd className={value}>
                <code>{product.code}</code>
              </dd>
            </div>
            <div className={row}>
              <dt className={term}>Kategoria</dt>
              <dd className={value}>{category}</dd>
            </div>
            <div className={row}>
              <dt className={term}>Cena</dt>
              <dd className={`${value} text-xl font-bold`}>{formatPrice(product.price)}</dd>
            </div>
            <div className={row}>
              <dt className={term}>Stan magazynowy</dt>
              <dd className={`${value} font-bold ${inStock ? "text-ok" : "text-danger"}`}>
                {inStock ? `dostępny — ${product.amount} szt.` : "niedostępny — 0 szt."}
              </dd>
            </div>
            <div className={row}>
              <dt className={term}>Data dodania</dt>
              <dd className={value}>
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
