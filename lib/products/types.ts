// Product contract (Lab 06). Only types and constants live here,
// so this module is safe to import from both server and client code.

export const PRODUCT_TYPES = ["cpu", "gpu", "ram", "disk"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const STOCK_FILTERS = ["all", "available", "unavailable"] as const;
export type StockFilter = (typeof STOCK_FILTERS)[number];

export const PRODUCT_SORTS = ["name", "newest"] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const INT32_MAX = 2147483647;

export interface Product {
  /** Unique integer 1..2147483647. */
  id: number;
  /** Unique code: 10 uppercase ASCII letters or digits. */
  code: string;
  /** Display name (original spelling is kept). */
  name: string;
  type: ProductType;
  /** Price in grosze (integer 0..2147483647). */
  price: number;
  /** Units in stock (integer 0..2147483647). */
  amount: number;
  description: string;
  /** UTC timestamp YYYY-MM-DDTHH:mm:ss.sssZ, years 0001–9999. */
  date: string;
  /** Local URL of an image from public/, e.g. /images/products/cpu.webp. */
  image: string;
}

export interface ProductCriteria {
  /** Only one category; undefined = all categories. */
  type?: ProductType;
  /** Stock filter; undefined = "all". */
  stock?: StockFilter;
  /** Sort order; undefined = "name". */
  sort?: ProductSort;
}

/**
 * Read contract shared by every adapter (in-memory in tests, PostgreSQL in the app).
 * - getProducts: [] for no results; ordering name = nameSortKey asc, id asc / newest = date desc, id asc.
 * - getProductById: null for an unknown or out-of-range id (never an ORM error).
 * - Any infrastructure failure rejects the promise - never turned into [] or null.
 */
export interface ProductRepository {
  getProducts(criteria: ProductCriteria): Promise<Product[]>;
  getProductById(id: number): Promise<Product | null>;
  /** Number of products per category, computed by the source (no full read just to count). */
  countProductsByType(): Promise<Record<ProductType, number>>;
}

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  cpu: "Procesor",
  gpu: "Karta graficzna",
  ram: "Pamięć RAM",
  disk: "Dysk",
};
