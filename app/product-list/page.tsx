import type { Metadata } from "next";

export const metadata: Metadata = { title: "Katalog produktów" };

export default function ProductListPage() {
  return (
    <>
      <h1>Katalog produktów</h1>
      <p className="muted">Katalog zostanie podłączony do repozytorium produktów.</p>
    </>
  );
}
