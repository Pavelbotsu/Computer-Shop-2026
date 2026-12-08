// Parsing of untrusted cart input (Lab 09). Pure functions: no database, no session.
// Values arrive from FormData (strings) or from a client calling a Server Action directly
// (anything at all), so every function accepts `unknown`.
import { isProductId } from "@/lib/products/product-id";
import { INT32_MAX } from "@/lib/products/types";

export const MIN_CART_QUANTITY = 1;
export const MAX_CART_QUANTITY = 99;

const INTEGER_TEXT = /^-?(0|[1-9][0-9]*)$/;

/** Whole-string integer: 5 or "5"; rejects "5abc", "1.5", "1e3", " 5", "" and non-safe numbers. */
function toSafeInteger(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isSafeInteger(raw) ? raw : null;
  if (typeof raw === "string" && INTEGER_TEXT.test(raw)) {
    const value = Number(raw);
    return Number.isSafeInteger(value) ? value : null;
  }
  return null;
}

/** Product id in the Lab 06 range 1..2147483647, or null. */
export function parseProductIdInput(raw: unknown): number | null {
  const value = toSafeInteger(raw);
  return value !== null && isProductId(value) ? value : null;
}

/** CartItem.id is a PostgreSQL SERIAL (INTEGER): 1..2147483647, or null. */
export function parseCartItemIdInput(raw: unknown): number | null {
  const value = toSafeInteger(raw);
  return value !== null && value >= 1 && value <= INT32_MAX ? value : null;
}

export type QuantityParse = { ok: true; value: number } | { ok: false; message: string };

/** Quantity for "set quantity": integer 1..99. Zero is an error - removing is a separate operation. */
export function parseQuantityInput(raw: unknown): QuantityParse {
  if (raw === undefined || raw === null || raw === "") return { ok: false, message: "Podaj ilość." };
  const value = toSafeInteger(raw);
  if (value === null) return { ok: false, message: "Ilość musi być liczbą całkowitą." };
  if (value === 0) return { ok: false, message: "Ilość musi wynosić co najmniej 1. Aby usunąć pozycję, użyj „Usuń”." };
  if (value < MIN_CART_QUANTITY) return { ok: false, message: "Ilość nie może być ujemna." };
  if (value > MAX_CART_QUANTITY) return { ok: false, message: `Maksymalnie ${MAX_CART_QUANTITY} sztuk jednego produktu.` };
  return { ok: true, value };
}
