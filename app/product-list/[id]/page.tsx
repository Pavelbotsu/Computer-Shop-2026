import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import AddToCartButton from "@/components/cart/AddToCartButton";
import { connection } from "next/server";
import { formatDate, formatPrice } from "@/lib/format";
import { productImageAlt } from "@/lib/products/images";
import { loadProduct } from "@/lib/products/load-product";
import { PRODUCT_TYPE_LABELS } from "@/lib/products/types";

// Rendering policy (Lab 08): product data lives in PostgreSQL and can change (e.g. stock), so the
// page and its metadata are rendered on every request - `await connection()` before reading the
// database, no generateStaticParams/dynamicParams (the Lab 07 prerendering experiment is removed).
// loadProduct: one read per request, shared by generateMetadata and the page (React cache()).
// null  → invalid id format/range or unknown id (→ notFound()).
// throw → repository failure; it is NOT turned into null, so error.tsx handles it.

export async function generateMetadata({ params }: PageProps<"/product-list/[id]">): Promise<Metadata> {
  await connection();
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
  await connection();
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
          <AddToCartButton productId={product.id} available={inStock} returnTo={`/product-list/${product.id}`} />
          <h2>Opis</h2>
          <p>{product.description}</p>
        </div>
      </div>
    </article>
  );
}
