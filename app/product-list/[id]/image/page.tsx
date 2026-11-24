import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import ProductImageLarge from "@/components/products/ProductImageLarge";
import { loadProduct } from "@/lib/products/load-product";

// Full image page: used on direct entry, refresh or a shared link to /product-list/<id>/image.
// A client-side click from the product page is intercepted and shows the modal instead.
export async function generateMetadata({ params }: PageProps<"/product-list/[id]/image">): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const product = await loadProduct(id);
  return { title: product ? `Obraz: ${product.name}` : "Nie znaleziono produktu" };
}

export default async function ProductImagePage({ params }: PageProps<"/product-list/[id]/image">) {
  await connection();
  const { id } = await params;
  const product = await loadProduct(id);
  if (!product) notFound();

  return (
    <article className="image-page" aria-labelledby="image-page-title">
      <p>
        <Link href={`/product-list/${product.id}`}>← Wróć do produktu</Link>
      </p>
      <h1 id="image-page-title">{product.name}</h1>
      <ProductImageLarge product={product} />
    </article>
  );
}
