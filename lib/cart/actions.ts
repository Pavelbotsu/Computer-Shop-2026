"use server";

// Server Actions of the cart (Lab 09). Every export here is a public POST endpoint that anyone can
// call with any arguments - hiding a button protects nothing. Therefore each action:
//   - reads only the named fields of the form (closed contract, never the whole object to the ORM),
//   - never accepts an owner, cart id, price or total,
//   - gets the owner from the verified session inside myCart (lib/cart/protected-cart.ts).
// Next.js additionally accepts Server Action POSTs only when Origin matches Host (CSRF protection
// of this mechanism); Better Auth's own checks cover /api/auth only.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { CartActionState } from "./action-state";
import type { CartResult } from "./cart-types";
import { myCart } from "./my-cart";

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

export async function checkoutAction(_previous: CartActionState, form: FormData): Promise<CartActionState> {
  // Expected problems (empty cart, missing stock, no session) come back as a controlled state.
  const result = await myCart.checkout(form.get("requestKey"));
  if (!result.ok) return toState(result);
  revalidatePath("/basket");
  revalidatePath("/order-history");
  // The emptied cart would unmount the form and its message, so show the placed order instead.
  // redirect() throws NEXT_REDIRECT on purpose - it is called outside any try/catch.
  redirect(`/order-history/${result.value.number}?placed=1`);
}

export async function removeItemAction(_previous: CartActionState, form: FormData): Promise<CartActionState> {
  return afterWrite(await myCart.removeItem(form.get("itemId")));
}
