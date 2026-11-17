import Form from "next/form";
import Link from "next/link";
import type { CatalogSettings } from "@/lib/products/catalog-params";
import { PRODUCT_TYPE_LABELS, PRODUCT_TYPES } from "@/lib/products/types";

// Server Component. <Form action="/product-list"> from next/form behaves like a GET form:
// the selected values become the query string, and on submit Next.js performs a client-side
// navigation that PUSHES a history entry, so Back/Forward restore earlier filter settings.
// Without JavaScript it still works as a plain GET form (progressive enhancement).
// The `key` remounts the form when the URL changes (e.g. Back), so the uncontrolled
// <select> defaultValue always matches the URL.
// Styling: Tailwind CSS 4 utilities (Lab 07 extension).

const field = "flex min-w-[min(100%,12rem)] flex-1 flex-col gap-1 sm:flex-none";
const label = "text-sm font-semibold";
const select = "rounded-md border border-muted bg-surface px-2 py-1.5 text-base text-inherit";

export default function CatalogFilters({ settings }: { settings: CatalogSettings }) {
  return (
    <Form
      action="/product-list"
      key={`${settings.type}|${settings.stock}|${settings.sort}`}
      className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-3 rounded-lg border border-border bg-surface p-4"
      aria-label="Filtry katalogu"
    >
      <div className={field}>
        <label htmlFor="filter-type" className={label}>
          Kategoria
        </label>
        <select id="filter-type" name="type" defaultValue={settings.type} className={select}>
          <option value="all">Wszystkie kategorie</option>
          {PRODUCT_TYPES.map((type) => (
            <option key={type} value={type}>
              {PRODUCT_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
      </div>
      <div className={field}>
        <label htmlFor="filter-stock" className={label}>
          Dostępność
        </label>
        <select id="filter-stock" name="stock" defaultValue={settings.stock} className={select}>
          <option value="all">Wszystkie produkty</option>
          <option value="available">Tylko dostępne</option>
          <option value="unavailable">Tylko niedostępne</option>
        </select>
      </div>
      <div className={field}>
        <label htmlFor="filter-sort" className={label}>
          Sortowanie
        </label>
        <select id="filter-sort" name="sort" defaultValue={settings.sort} className={select}>
          <option value="name">Według nazwy (A–Z)</option>
          <option value="newest">Od najnowszych</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit">Zastosuj</button>
        <Link href="/product-list" className="font-semibold">
          Wyczyść filtry
        </Link>
      </div>
    </Form>
  );
}
