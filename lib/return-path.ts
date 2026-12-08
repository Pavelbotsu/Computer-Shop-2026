// Where to go back after signing in (Lab 09). Only known application paths are accepted - never an
// external URL, a protocol-relative "//host" or a backslash trick - so the login flow cannot be used
// as an open redirect. Better Auth additionally rejects callbackURLs outside its trusted origins.

const ALLOWED_PREFIXES = ["/basket", "/order-history", "/account", "/product-list", "/catalog"] as const;
export const DEFAULT_RETURN_PATH = "/basket";

export function safeReturnPath(raw: unknown): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 200) return DEFAULT_RETURN_PATH;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) {
    return DEFAULT_RETURN_PATH;
  }
  let url: URL;
  try {
    url = new URL(raw, "http://shop.invalid");
  } catch {
    return DEFAULT_RETURN_PATH;
  }
  if (url.origin !== "http://shop.invalid") return DEFAULT_RETURN_PATH;
  const allowed = url.pathname === "/" || ALLOWED_PREFIXES.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`));
  return allowed ? `${url.pathname}${url.search}` : DEFAULT_RETURN_PATH;
}
