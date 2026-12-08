"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";

export default function CatalogSectionError({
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
    <section className="content" aria-labelledby="catalog-section-error-title">
      <h1 id="catalog-section-error-title">Nie udało się wczytać kategorii</h1>
      <p className="notice error" role="alert">
        Wystąpił nieoczekiwany problem po stronie serwera. Spróbuj ponownie za chwilę.
      </p>
      {error.digest && <p className="muted">Kod zgłoszenia: {error.digest}</p>}
      <button type="button" onClick={() => retry()}>
        Spróbuj ponownie
      </button>
    </section>
  );
}
