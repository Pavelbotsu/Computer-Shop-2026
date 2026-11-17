import FeaturedPanel from "@/components/products/FeaturedPanel";

// Fallback of the @featured slot for URLs it has no page for (/product-list/[id], /product-list/[id]/image).
// On a soft navigation Next.js keeps the slot's previous content; on a hard navigation (direct entry,
// refresh) it cannot recover that state and renders default.tsx — without it the route would be a 404.
// Rendering the same panel keeps both kinds of navigation consistent.
export default function FeaturedDefault() {
  return <FeaturedPanel />;
}
