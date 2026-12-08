import FeaturedPanel from "@/components/products/FeaturedPanel";

// Slot @featured for the URL /product-list. A slot is NOT a URL segment:
// "@featured" never appears in the address; it is passed to product-list/layout.tsx as the `featured` prop.
export default function FeaturedSlot() {
  return <FeaturedPanel />;
}
