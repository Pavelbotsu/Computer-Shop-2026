import { parseProductCriteria } from "@/lib/products/criteria";
import { productRepository } from "@/lib/products/repository";
import { logServerError } from "@/lib/log";

/**
 * GET /api/products?type=cpu|gpu|ram|disk&stock=all|available|unavailable&sort=name|newest
 *   200 → Product[] (may be [] for a valid query without results)
 *   400 → { error, details[] } for invalid parameters
 *   500 → generic message; details only in the server log
 * Shares productRepository with the catalog page — the page never calls this endpoint over HTTP.
 */
export async function GET(request: Request) {
  const parsed = parseProductCriteria(new URL(request.url).searchParams);
  if (!parsed.ok) {
    return Response.json({ error: "Invalid query parameters", details: parsed.errors }, { status: 400 });
  }

  try {
    const products = await productRepository.getProducts(parsed.criteria);
    return Response.json(products);
  } catch (error) {
    logServerError("api.products", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
