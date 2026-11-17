import Link from "next/link";
import NavLink from "@/components/NavLink";

// Catalog section layout, shared by the list and product details (/product-list/[id]):
// the breadcrumb, the pricing note and the side panel stay mounted while the user moves between them.
// `featured` comes from the parallel route slot app/product-list/@featured,
// `modal` from app/product-list/@modal (image modal via an intercepting route).
// The "Katalog" crumb is a plain link back to the catalog, so a product opened directly
// (no browser history) can still return to the list.
export default function CatalogLayout({ children, featured, modal }: LayoutProps<"/product-list">) {
  return (
    <div className="catalog">
      <nav aria-label="Ścieżka nawigacji" className="breadcrumbs">
        <ol>
          <li>
            <Link href="/">Start</Link>
          </li>
          <li>
            <NavLink href="/product-list">Katalog</NavLink>
          </li>
        </ol>
      </nav>
      <div className="catalog-columns">
        <div className="catalog-main">{children}</div>
        <aside className="catalog-aside" aria-label="Polecane produkty">
          {featured}
        </aside>
      </div>
      <aside className="catalog-note" aria-label="Informacja o cenach">
        Ceny w złotych (PLN), z VAT. Produkty z zerowym stanem są widoczne i oznaczone jako niedostępne.
      </aside>
      {modal}
    </div>
  );
}
