// Cart contract shared by the data module, the protected layer and the views (Lab 09).
import type { ProductType } from "@/lib/products/types";

export type CartErrorCode =
  | "UNAUTHENTICATED"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "PRODUCT_NOT_FOUND"
  | "UNAVAILABLE"
  | "QUANTITY_LIMIT"
  | "INSUFFICIENT_STOCK"
  | "SERVER_ERROR";

export type CartField = "productId" | "itemId" | "quantity";

/** Controlled result of a cart operation: expected problems are values, not exceptions. */
export type CartResult<T = undefined> =
  | { ok: true; value: T; message?: string }
  | { ok: false; code: CartErrorCode; message: string; field?: CartField; available?: number };

/** One cart line as a view needs it: current server data, never values sent by the browser. */
export interface CartLineView {
  itemId: number;
  productId: number;
  name: string;
  code: string;
  type: ProductType;
  image: string;
  /** Current unit price in grosze (from Product). */
  unitPrice: number;
  quantity: number;
  /** unitPrice x quantity in grosze. */
  lineTotal: bigint;
  /** Current stock - the cart does not reserve anything. */
  available: number;
  /** Set when the line no longer fits the stock and must be reduced or removed. */
  problem: null | "UNAVAILABLE" | "EXCEEDS_STOCK";
}

export interface CartView {
  items: CartLineView[];
  /** Sum of line totals in grosze; bigint so it can never lose precision. */
  totalGrosze: bigint;
  /** Sum of quantities. */
  itemCount: number;
  hasProblems: boolean;
}

export const EMPTY_CART: CartView = Object.freeze({ items: [], totalGrosze: 0n, itemCount: 0, hasProblems: false });

export function failure(code: CartErrorCode, message: string, extra: { field?: CartField; available?: number } = {}): CartResult<never> {
  return { ok: false, code, message, ...extra };
}
