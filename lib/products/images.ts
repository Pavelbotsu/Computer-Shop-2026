import { PRODUCT_TYPE_LABELS, type Product } from "./types";

// Alt texts for real images; every other image is a shared category placeholder.
const IMAGE_ALT: Record<string, string> = {
  "/images/products/intel-core-ultra-5.webp": "Logo Intel Core Ultra 5",
  "/images/products/intel-core-ultra-7.webp": "Logo Intel Core Ultra 7",
  "/images/products/amd-ryzen-5-7600.webp": "Zdjęcie procesora AMD Ryzen 5 7600",
  "/images/products/amd-ryzen-9-7900x.webp": "Zdjęcie procesora AMD Ryzen 9 7900X",
  "/images/products/amd-ryzen-9-5900x.webp": "Zdjęcie procesora AMD Ryzen 9 5900X",
  "/images/products/amd-ryzen-9-9950x.webp": "Zdjęcie procesora AMD Ryzen 9 9950X",
  "/images/products/amd-radeon-graphics.webp": "Logo AMD Radeon Graphics",
};

export function productImageAlt(product: Pick<Product, "image" | "type">): string {
  return IMAGE_ALT[product.image] ?? `Grafika kategorii: ${PRODUCT_TYPE_LABELS[product.type]}`;
}
