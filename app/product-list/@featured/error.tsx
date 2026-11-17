"use client";

// A failure of the side panel must not take down the catalog next to it:
// this boundary only replaces the @featured slot.
export default function FeaturedError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <section className="featured" aria-labelledby="featured-error-title">
      <h2 id="featured-error-title">Polecane</h2>
      <p role="alert">Nie udało się wczytać polecanych produktów.</p>
      <button type="button" onClick={() => retry()}>
        Spróbuj ponownie
      </button>
    </section>
  );
}
