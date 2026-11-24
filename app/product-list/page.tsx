import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import CatalogFilters from "@/components/products/CatalogFilters";
import ProductList from "@/components/products/ProductList";
import { describeIssue, parseCatalogSearchParams, toProductCriteria } from "@/lib/products/catalog-params";
import { productRepository } from "@/lib/products/repository";
import { PRODUCT_TYPE_LABELS } from "@/lib/products/types";

export const metadata: Metadata = { title: "Katalog produktów" };

const STOCK_LABELS = { all: "wszystkie", available: "tylko dostępne", unavailable: "tylko niedostępne" } as const;
const SORT_LABELS = { name: "według nazwy (A–Z)", newest: "od najnowszych" } as const;

// Server Component: the URL is the source of truth for the catalog state.
// Rendering policy (Lab 08): read PostgreSQL on every request - `await connection()` makes the
// intent explicit (searchParams alone would also make the page dynamic). The repository call runs
// only on the server and receives validated, typed criteria — never the raw URL object.
export default async function ProductListPage({ searchParams }: PageProps<"/product-list">) {
  await connection();
  const { settings, issues } = parseCatalogSearchParams(await searchParams);
  const products = await productRepository.getProducts(toProductCriteria(settings));

  return (
    <>
      <h1>Katalog produktów</h1>
      <CatalogFilters settings={settings} />

      {issues.length > 0 && (
        <div className="notice" role="status">
          <ul className="my-0 pl-5">
            {issues.map((issue) => (
              <li key={issue.param}>{describeIssue(issue)}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="muted" aria-live="polite">
        Kategoria: {settings.type === "all" ? "wszystkie" : PRODUCT_TYPE_LABELS[settings.type]} · dostępność:{" "}
        {STOCK_LABELS[settings.stock]} · sortowanie: {SORT_LABELS[settings.sort]}. Liczba produktów: {products.length}.
      </p>

      {products.length === 0 ? (
        <div className="notice" role="status">
          <p>Brak produktów spełniających wybrane kryteria.</p>
          <p>
            <Link href="/product-list">Wyczyść filtry</Link>
          </p>
        </div>
      ) : (
        <ProductList products={products} />
      )}
    </>
  );
}
