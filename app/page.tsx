import Link from "next/link";
import { SITE } from "@/lib/site";

export default function HomePage() {
  return (
    <section className="content" aria-labelledby="home-title">
      <h1 id="home-title">{SITE.name}</h1>
      <p className="lead">
        Podstawa aplikacji sklepu komputerowego rozwijanej na kolejnych laboratoriach: katalog procesorów, kart
        graficznych, pamięci RAM i dysków odczytywany po stronie serwera przez repozytorium produktów.
      </p>
      <h2>Autor</h2>
      <p>
        <strong>{SITE.author}</strong>, grupa {SITE.group}
        <br />
        {SITE.course}
      </p>
      <p>
        <Link className="button-link" href="/product-list">
          Przejdź do katalogu
        </Link>
      </p>
    </section>
  );
}
