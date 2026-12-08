import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { formatPrice } from "@/lib/format";
import { parseCatalogPath } from "@/lib/products/catalog-path";
import { productRepository } from "@/lib/products/repository";
import { PRODUCT_TYPE_LABELS, PRODUCT_TYPES, type Product, type ProductType } from "@/lib/products/types";

// Extension: optional catch-all segment [[...slug]] in a separate /catalog section.
//   /catalog            → slug undefined   → list of categories
//   /catalog/gpu        → slug ["gpu"]     → products of one category
//   /catalog/gpu/42     → slug ["gpu","42"] → product, only if product 42 really is a gpu
// The basic /product-list/[id] route is untouched; this section only reads the same repository.

type View =
  | { kind: "root"; counts: Record<ProductType, number> }
  | { kind: "category"; type: Product["type"]; products: Product[] }
  | { kind: "product"; product: Product };

const loadView = cache(async (slugKey: string): Promise<View | null> => {
  const slug = slugKey === "" ? [] : slugKey.split("/");
  const path = parseCatalogPath(slug);
  if (!path) return null;

  if (path.kind === "root") {
    // Counted by the database (GROUP BY), not by loading every product into memory.
    return { kind: "root", counts: await productRepository.countProductsByType() };
  }
  if (path.kind === "category") {
    return { kind: "category", type: path.type, products: await productRepository.getProducts({ type: path.type }) };
  }
  const product = await productRepository.getProductById(path.id);
  // Existing product in another category (e.g. /catalog/ram/5 for a CPU) is "not found" here.
  if (!product || product.type !== path.type) return null;
  return { kind: "product", product };
});

// Used by both generateMetadata and the page: read the database per request (Lab 08 policy).
async function viewFor(params: Promise<{ slug?: string[] }>) {
  await connection();
  const { slug } = await params;
  return loadView((slug ?? []).join("/"));
}

export async function generateMetadata({ params }: PageProps<"/catalog/[[...slug]]">): Promise<Metadata> {
  const view = await viewFor(params);
  if (!view) return { title: "Nie znaleziono strony" };
  if (view.kind === "root") return { title: "Kategorie" };
  if (view.kind === "category") return { title: `Kategoria: ${PRODUCT_TYPE_LABELS[view.type]}` };
  return { title: `${view.product.name} — kategoria` };
}

export default async function CatalogSectionPage({ params }: PageProps<"/catalog/[[...slug]]">) {
  const view = await viewFor(params);
  if (!view) notFound();

  if (view.kind === "root") {
    return (
      <section className="content">
        <h1>Kategorie</h1>
        <p className="muted">Przegląd katalogu według ścieżki: kategoria → produkt.</p>
        <ul className="category-list">
          {PRODUCT_TYPES.map((type) => (
            <li key={type}>
              <Link href={`/catalog/${type}`}>{PRODUCT_TYPE_LABELS[type]}</Link>{" "}
              <span className="muted">({view.counts[type]} produktów)</span>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (view.kind === "category") {
    const label = PRODUCT_TYPE_LABELS[view.type];
    return (
      <section className="content">
        <p>
          <Link href="/catalog">← Wszystkie kategorie</Link>
        </p>
        <h1>{label}</h1>
        <p className="muted">
          {view.products.length} produktów, według nazwy. Ten sam wynik z filtrem w adresie:{" "}
          <Link href={`/product-list?type=${view.type}`}>/product-list?type={view.type}</Link>
        </p>
        <ul className="category-products">
          {view.products.map((product) => (
            <li key={product.id}>
              <Link href={`/catalog/${view.type}/${product.id}`}>{product.name}</Link>{" "}
              <span className="muted">
                {formatPrice(product.price)} · {product.amount > 0 ? "dostępny" : "niedostępny"}
              </span>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  const { product } = view;
  return (
    <section className="content">
      <p>
        <Link href={`/catalog/${product.type}`}>← {PRODUCT_TYPE_LABELS[product.type]}</Link>
      </p>
      <h1>{product.name}</h1>
      <p>
        {PRODUCT_TYPE_LABELS[product.type]} · {formatPrice(product.price)} ·{" "}
        {product.amount > 0 ? `dostępny (${product.amount} szt.)` : "niedostępny"}
      </p>
      <p>
        <Link href={`/product-list/${product.id}`}>Pełne szczegóły produktu</Link>
      </p>
    </section>
  );
}
