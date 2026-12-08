"use server";

// Server Actions of the cart (Lab 09). Every export here is a public POST endpoint that anyone can
// call with any arguments - hiding a button protects nothing. Therefore each action:
//   - reads only the named fields of the form (closed contract, never the whole object to the ORM),
//   - never accepts an owner, cart id, price or total,
//   - gets the owner from the verified session inside myCart (lib/cart/protected-cart.ts).
// Next.js additionally accepts Server Action POSTs only when Origin matches Host (CSRF protection
// of this mechanism); Better Auth's own checks cover /api/auth only.
import { revalidatePath } from "next/cache";
import type { CartErrorCode, CartField, CartResult } from "./cart-types";
import { myCart } from "./my-cart";

/** Serializable state for useActionState. */
export interface CartActionState {
  status: "idle" | "success" | "error";
  message: string;
  code?: CartErrorCode;
  field?: CartField;
  /** Bumped on every response so the UI can react even to a repeated identical message. */
  at: number;
}

function toState(result: CartResult<unknown>): CartActionState {
  if (result.ok) return { status: "success", message: result.message ?? "Zapisano.", at: Date.now() };
  return { status: "error", message: result.message, code: result.code, field: result.field, at: Date.now() };
}

function afterWrite(result: CartResult<unknown>): CartActionState {
  // Only after a successful write: the next render of /basket reads fresh data from the database.
  if (result.ok) revalidatePath("/basket");
  return toState(result);
}

export async function addToCartAction(_previous: CartActionState, form: FormData): Promise<CartActionState> {
  return afterWrite(await myCart.addProduct(form.get("productId")));
}

export async function setQuantityAction(_previous: CartActionState, form: FormData): Promise<CartActionState> {
  return afterWrite(await myCart.setQuantity(form.get("itemId"), form.get("quantity")));
}

export async function removeItemAction(_previous: CartActionState, form: FormData): Promise<CartActionState> {
  return afterWrite(await myCart.removeItem(form.get("itemId")));
}
