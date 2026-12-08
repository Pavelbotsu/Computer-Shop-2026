import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Nie znaleziono strony" };

// Root not-found view: shown for every URL that matches no route.
export default function NotFound() {
  return (
    <section className="content" aria-labelledby="not-found-title">
      <h1 id="not-found-title">Nie znaleziono strony</h1>
      <p className="notice error">Strona o podanym adresie nie istnieje albo została przeniesiona.</p>
      <p>
        <Link href="/">Wróć na stronę główną</Link> lub <Link href="/product-list">przejdź do katalogu</Link>.
      </p>
    </section>
  );
}
