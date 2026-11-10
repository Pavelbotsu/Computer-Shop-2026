import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Koszyk" };

// A feature that is not implemented yet is an expected state — not an error and not a 404.
export default function BasketPage() {
  return (
    <section className="content" aria-labelledby="basket-title">
      <h1 id="basket-title">Koszyk</h1>
      <p className="notice" role="status">
        Koszyk nie został jeszcze zaimplementowany.
      </p>
      <p>
        Ta funkcja pojawi się na kolejnych zajęciach. Tymczasem możesz{" "}
        <Link href="/product-list">przejrzeć katalog produktów</Link>.
      </p>
    </section>
  );
}
