import Link from "next/link";

// Catalog section layout. Shared by the list now and by product details
// (/product-list/[id]) in Lab 07: the breadcrumb and the pricing note stay
// mounted while the user moves between the list and a product page.
export default function CatalogLayout({ children }: LayoutProps<"/product-list">) {
  return (
    <div className="catalog">
      <nav aria-label="Ścieżka nawigacji" className="breadcrumbs">
        <ol>
          <li>
            <Link href="/">Start</Link>
          </li>
          <li>
            <Link href="/product-list">Katalog</Link>
          </li>
        </ol>
      </nav>
      {children}
      <aside className="catalog-note" aria-label="Informacja o cenach">
        Ceny w złotych (PLN), z VAT. Produkty z zerowym stanem są widoczne i oznaczone jako niedostępne.
      </aside>
    </div>
  );
}
