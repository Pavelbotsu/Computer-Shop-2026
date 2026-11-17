"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";

// Error boundary of the product details segment. A repository failure is an unexpected
// error — it is NOT shown as "product not found". The server message is never displayed
// (production hides it anyway); the digest matches the entry in the server log.
export default function ProductError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="content" aria-labelledby="product-error-title">
      <h1 id="product-error-title">Nie udało się wczytać produktu</h1>
      <p className="notice error" role="alert">
        Wystąpił nieoczekiwany problem po stronie serwera. Spróbuj ponownie za chwilę.
      </p>
      {error.digest && <p className="muted">Kod zgłoszenia: {error.digest}</p>}
      <p className="flex flex-wrap items-center gap-3">
        {/* retry() re-fetches the data and re-renders the segment (Next.js 16.3). */}
        <button type="button" onClick={() => retry()}>
          Spróbuj ponownie
        </button>
        <Link href="/product-list">Wróć do katalogu</Link>
      </p>
    </section>
  );
}
