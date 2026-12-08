"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";

// Error boundary for the catalog segment (wraps page.tsx, not the layout of the same segment).
// The user message is generic on purpose: in production the server error message is hidden
// and only the digest is available to match this report with the server log.
export default function CatalogError({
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
    <section className="content" aria-labelledby="catalog-error-title">
      <h1 id="catalog-error-title">Nie udało się wczytać katalogu</h1>
      <p className="notice error" role="alert">
        Wystąpił nieoczekiwany problem po stronie serwera. Spróbuj ponownie za chwilę.
      </p>
      {error.digest && <p className="muted">Kod zgłoszenia: {error.digest}</p>}
      {/* retry() re-fetches the data and re-renders the segment (Next.js 16.3). */}
      <button type="button" onClick={() => retry()}>
        Spróbuj ponownie
      </button>
    </section>
  );
}
