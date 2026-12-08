// Loading state of the catalog segment. Next.js wraps page.tsx in <Suspense> with this
// fallback, so the layout (header, breadcrumbs) is sent immediately and the catalog
// streams in when the asynchronous repository read finishes.
export default function CatalogLoading() {
  return (
    <div role="status" aria-live="polite">
      <h1>Katalog produktów</h1>
      <p className="muted">Ładowanie produktów…</p>
    </div>
  );
}
