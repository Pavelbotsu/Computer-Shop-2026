/** Relation of a navigation link to the current pathname. */
export type LinkState = "page" | "section" | null;

/**
 * "page"    — the link points exactly at the current page (aria-current="page").
 * "section" — the current page lies inside the link's section, e.g. /product-list/7
 *             for the "Katalog" link (aria-current="true").
 * The home page "/" is matched exactly; other links match on a whole segment boundary,
 * so /product-listing or /product-list-old do NOT activate /product-list.
 */
export function linkState(pathname: string, href: string): LinkState {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === href) return "page";
  if (href === "/") return null;
  return path.startsWith(`${href}/`) ? "section" : null;
}
