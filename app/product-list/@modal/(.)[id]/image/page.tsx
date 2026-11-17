import { notFound } from "next/navigation";
import ImageModal from "@/components/ImageModal";
import ProductImageLarge from "@/components/products/ProductImageLarge";
import { loadProduct } from "@/lib/products/load-product";

// Intercepting route: "(.)" = same route-segment level as the slot's layout (/product-list),
// so it intercepts /product-list/[id]/image. The @modal folder is a slot and does not count
// as a level. Only soft navigations are intercepted; direct entry renders [id]/image/page.tsx.
export default async function ImageModalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await loadProduct(id);
  if (!product) notFound();

  return (
    <ImageModal title={product.name}>
      <ProductImageLarge product={product} />
    </ImageModal>
  );
}
