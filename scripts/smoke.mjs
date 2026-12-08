// Post-deployment smoke test (Lab 10): `node scripts/smoke.mjs <base-url> [expected-commit-sha]`
// Used by the deploy jobs in GitHub Actions and by hand during acceptance. Fails (exit 1) when:
//  - /api/health does not report the expected commit within 90 s (the new deployment is not live),
//  - the database check is not ok, the catalog API does not return 100 products,
//  - the basket does not answer with the sign-in view, or an unknown URL is not a 404.
// Deployment Protection (staging): set VERCEL_AUTOMATION_BYPASS_SECRET to send the bypass header.
const [base, expectedSha] = process.argv.slice(2);
if (!base) {
  console.error("usage: node scripts/smoke.mjs <base-url> [expected-commit-sha]");
  process.exit(2);
}
const headers = process.env.VERCEL_AUTOMATION_BYPASS_SECRET ? { "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET } : {};
const get = (path) => fetch(new URL(path, base), { headers, redirect: "manual", cache: "no-store" });
const problems = [];
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` - ${detail}` : ""}`);
  if (!ok) problems.push(label);
};

let health = null;
for (let attempt = 1; attempt <= 18; attempt++) {
  const response = await get("/api/health").catch(() => null);
  health = response && response.headers.get("content-type")?.includes("json") ? { code: response.status, ...(await response.json()) } : { code: response?.status };
  if (health.code === 200 && (!expectedSha || health.commit === expectedSha)) break;
  await new Promise((resolve) => setTimeout(resolve, 5000));
}
check(health?.code === 200 && health.status === "ok", "GET /api/health", JSON.stringify(health));
if (expectedSha) check(health?.commit === expectedSha, "deployed commit", `${health?.commit} (expected ${expectedSha})`);

const api = await get("/api/products");
const products = api.ok ? await api.json() : [];
check(api.status === 200 && Array.isArray(products) && products.length === 100, "GET /api/products", `${api.status}, ${products.length} products`);
const priced = Array.isArray(products) && products.every((p) => Number.isInteger(p.price) && p.price >= 0);
check(priced, "prices are integer grosze");

const catalog = await get("/product-list?type=gpu&stock=available&sort=newest");
check(catalog.status === 200, "GET /product-list with filters", String(catalog.status));
const details = await get("/product-list/5");
const detailsHtml = await details.text();
check(details.status === 200 && detailsHtml.includes("zł"), "GET /product-list/5", String(details.status));
const image = products[0] ? await get(products[0].image) : null;
check(image?.status === 200 && image.headers.get("content-type")?.startsWith("image/"), "product image", `${image?.status} ${image?.headers.get("content-type")}`);

const basket = await get("/basket");
check(basket.status === 200 && (await basket.text()).includes("Koszyk jest dostępny po zalogowaniu"), "GET /basket without session → sign-in view");
const missing = await get("/this-page-does-not-exist");
check(missing.status === 404, "unknown URL → 404", String(missing.status));

if (problems.length > 0) {
  console.error(`smoke test failed: ${problems.join(", ")}`);
  process.exit(1);
}
console.log(`smoke test passed for ${base}${expectedSha ? ` at ${expectedSha}` : ""}`);
