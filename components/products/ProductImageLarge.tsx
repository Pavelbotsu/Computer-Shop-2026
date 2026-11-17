import Image from "next/image";
import { productImageAlt } from "@/lib/products/images";
import type { Product } from "@/lib/products/types";

// Large product image, shared by the modal and the full image page.
export default function ProductImageLarge({ product }: { product: Product }) {
  return (
    <Image
      src={product.image}
      alt={productImageAlt(product)}
      width={800}
      height={800}
      sizes="(max-width: 50rem) 90vw, 640px"
      className="image-large"
    />
  );
}
