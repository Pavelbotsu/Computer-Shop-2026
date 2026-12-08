// Loading state of the product details segment. Without it the catalog's loading.tsx
// (one level up) would be shown, i.e. "Katalog produktów — ładowanie produktów…" on a product page.
export default function ProductLoading() {
  return (
    <div role="status" aria-live="polite">
      <h1>Produkt</h1>
      <p className="muted">Ładowanie szczegółów produktu…</p>
    </div>
  );
}
