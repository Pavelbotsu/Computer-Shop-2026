import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SignInPrompt from "@/components/auth/SignInPrompt";
import CartLineControls from "@/components/cart/CartLineControls";
import CheckoutForm from "@/components/cart/CheckoutForm";
import { myCart } from "@/lib/cart/my-cart";
import { formatPrice } from "@/lib/format";
import { productImageAlt } from "@/lib/products/images";

export const metadata: Metadata = { title: "Koszyk" };

// Private page: the session is read from the request headers on every render (dynamic, never cached
// under a shared key). Prices and totals come from the server's current product data.
// A database failure throws and is shown by app/basket/error.tsx - never as an empty cart.
export default async function BasketPage() {
  const cart = await myCart.getMyCart();

  if (!cart) {
    return (
      <SignInPrompt
        title="Koszyk"
        text="Koszyk jest dostępny po zalogowaniu. Zaloguj się, aby dodawać produkty i zobaczyć swój koszyk."
        returnTo="/basket"
      />
    );
  }

  if (cart.items.length === 0) {
    return (
      <section className="content" aria-labelledby="basket-title">
        <h1 id="basket-title">Koszyk</h1>
        <p className="notice" role="status">
          Twój koszyk jest pusty. Suma: <strong>{formatPrice(0)}</strong>
        </p>
        <p>
          <Link href="/product-list">Przejdź do katalogu</Link>
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="basket-title">
      <h1 id="basket-title">Koszyk</h1>
      <p className="muted">
        Ceny i stany pochodzą z bieżących danych sklepu. Koszyk nie rezerwuje towaru — dostępność jest sprawdzana ponownie
        przy każdej zmianie.
      </p>
      {cart.hasProblems && (
        <p className="notice error" role="alert">
          Niektóre pozycje przekraczają aktualny stan magazynowy. Zmniejsz ich ilość lub usuń je z koszyka.
        </p>
      )}
      <ul className="m-0 grid list-none gap-3 p-0">
        {cart.items.map((item) => (
          <li key={item.itemId} className="flex flex-wrap gap-4 rounded-lg border border-border bg-surface p-4">
            <Image src={item.image} alt={productImageAlt(item)} width={72} height={72} className="h-18 w-18 rounded-md" />
            <div className="min-w-0 flex-1">
              <h2 className="m-0 text-lg">
                <Link href={`/product-list/${item.productId}`}>{item.name}</Link>
              </h2>
              <dl className="mt-1 mb-2 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
                <dt className="text-muted">Cena jednostkowa</dt>
                <dd className="m-0">{formatPrice(item.unitPrice)}</dd>
                <dt className="text-muted">Wartość</dt>
                <dd className="m-0 font-bold">{formatPrice(item.lineTotal)}</dd>
                <dt className="text-muted">W magazynie</dt>
                <dd className="m-0">{item.available} szt.</dd>
              </dl>
              {item.problem === "UNAVAILABLE" && (
                <p className="m-0 mb-2 text-sm font-semibold text-danger">Produkt jest niedostępny — usuń go z koszyka.</p>
              )}
              {item.problem === "EXCEEDS_STOCK" && (
                <p className="m-0 mb-2 text-sm font-semibold text-danger">
                  W magazynie zostało {item.available} szt. — zmniejsz ilość.
                </p>
              )}
              <CartLineControls itemId={item.itemId} quantity={item.quantity} max={item.available} label={item.name} />
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <p className="m-0">
          Sztuk: <strong>{cart.itemCount}</strong>
        </p>
        <p className="m-0 text-xl">
          Suma: <strong>{formatPrice(cart.totalGrosze)}</strong>
        </p>
        {/* A fresh idempotency key per render of the cart (checkout extension). */}
        <CheckoutForm requestKey={randomUUID()} disabled={cart.hasProblems} />
      </div>
    </section>
  );
}
