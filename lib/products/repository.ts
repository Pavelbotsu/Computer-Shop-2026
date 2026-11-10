import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { createProductRepository } from "./create-repository";
import type { Product } from "./types";
import { validateProducts } from "./validation";

// Data file lives outside public/, so it is never served as a static asset.
const DATA_FILE = path.join(process.cwd(), "data", "products.json");

// Loading experiment: optional artificial latency in ms, e.g. PRODUCT_REPOSITORY_DELAY_MS=1500.
// Default 0 — no delay.
const DELAY_MS = Math.max(0, Number(process.env.PRODUCT_REPOSITORY_DELAY_MS) || 0);

let cached: Promise<readonly Product[]> | null = null;

async function readAndValidate(): Promise<readonly Product[]> {
  const text = await readFile(DATA_FILE, "utf8");
  return validateProducts(JSON.parse(text));
}

/** Reads the JSON once per process; a failed read is not cached, so retry reads again. */
function loadProducts(): Promise<readonly Product[]> {
  if (!cached) {
    const pending = readAndValidate();
    cached = pending;
    pending.catch(() => {
      if (cached === pending) cached = null;
    });
  }
  if (DELAY_MS === 0) return cached;
  const data = cached;
  return new Promise<void>((resolve) => setTimeout(resolve, DELAY_MS)).then(() => data);
}

/** Server-side product repository backed by data/products.json (read-only). */
export const productRepository = createProductRepository(loadProducts);
