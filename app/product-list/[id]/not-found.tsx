import Link from "next/link";

// Shown by notFound() for an invalid id format, an id out of range or an unknown id.
// A repository failure never reaches this view — it is handled by error.tsx.
export default function ProductNotFound() {
  return (
    <section className="content" aria-labelledby="product-not-found-title">
      <h1 id="product-not-found-title">Nie znaleziono produktu</h1>
      <p className="notice error">Produkt o podanym identyfikatorze nie istnieje.</p>
      <p>
        <Link href="/product-list">Wróć do katalogu produktów</Link>
      </p>
    </section>
  );
}
