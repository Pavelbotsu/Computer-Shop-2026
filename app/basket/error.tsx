"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";

// Unexpected failure while reading the cart (e.g. database unavailable). Shown instead of the page -
// an outage must never look like an empty cart. No server error details reach the browser.
export default function BasketError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="content" aria-labelledby="basket-error-title">
      <h1 id="basket-error-title">Nie udało się wczytać koszyka</h1>
      <p className="notice error" role="alert">
        Wystąpił nieoczekiwany problem po stronie serwera. Twój koszyk nie został zmieniony. Spróbuj ponownie za chwilę.
      </p>
      {error.digest && <p className="muted">Kod zgłoszenia: {error.digest}</p>}
      <button type="button" onClick={() => retry()}>
        Spróbuj ponownie
      </button>
    </section>
  );
}
