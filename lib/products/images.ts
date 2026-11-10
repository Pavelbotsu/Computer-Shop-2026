import { PRODUCT_TYPE_LABELS, type Product } from "./types";

// Alt texts for real images; every other image is a shared category placeholder.
const IMAGE_ALT: Record<string, string> = {
  "/images/products/intel-core-ultra-5.webp": "Logo Intel Core Ultra 5",
  "/images/products/intel-core-ultra-7.webp": "Logo Intel Core Ultra 7",
};

export function productImageAlt(product: Pick<Product, "image" | "type">): string {
  return IMAGE_ALT[product.image] ?? `Grafika kategorii: ${PRODUCT_TYPE_LABELS[product.type]}`;
}
