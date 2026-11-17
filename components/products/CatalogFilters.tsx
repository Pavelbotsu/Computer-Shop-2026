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
export default function CatalogFilters({ settings }: { settings: CatalogSettings }) {
  return (
    <Form
      action="/product-list"
      key={`${settings.type}|${settings.stock}|${settings.sort}`}
      className="filters"
      aria-label="Filtry katalogu"
    >
      <div className="filter-field">
        <label htmlFor="filter-type">Kategoria</label>
        <select id="filter-type" name="type" defaultValue={settings.type}>
          <option value="all">Wszystkie kategorie</option>
          {PRODUCT_TYPES.map((type) => (
            <option key={type} value={type}>
              {PRODUCT_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
      </div>
      <div className="filter-field">
        <label htmlFor="filter-stock">Dostępność</label>
        <select id="filter-stock" name="stock" defaultValue={settings.stock}>
          <option value="all">Wszystkie produkty</option>
          <option value="available">Tylko dostępne</option>
          <option value="unavailable">Tylko niedostępne</option>
        </select>
      </div>
      <div className="filter-field">
        <label htmlFor="filter-sort">Sortowanie</label>
        <select id="filter-sort" name="sort" defaultValue={settings.sort}>
          <option value="name">Według nazwy (A–Z)</option>
          <option value="newest">Od najnowszych</option>
        </select>
      </div>
      <div className="filter-actions">
        <button type="submit">Zastosuj</button>
        <Link href="/product-list" className="secondary-link">
          Wyczyść filtry
        </Link>
      </div>
    </Form>
  );
}
