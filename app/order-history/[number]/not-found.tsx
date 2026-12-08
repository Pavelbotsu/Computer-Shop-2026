import Link from "next/link";

// Same view for "no such order" and "an order of another user".
export default function OrderNotFound() {
  return (
    <section className="content" aria-labelledby="order-not-found-title">
      <h1 id="order-not-found-title">Nie znaleziono zamówienia</h1>
      <p className="notice error">Nie masz zamówienia o takim numerze.</p>
      <p>
        <Link href="/order-history">Wróć do historii zamówień</Link>
      </p>
    </section>
  );
}
