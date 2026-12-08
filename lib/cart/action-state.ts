// State returned by the cart Server Actions to useActionState (serializable, no bigint).
import type { CartErrorCode, CartField } from "./cart-types";

export interface CartActionState {
  status: "idle" | "success" | "error";
  message: string;
  code?: CartErrorCode;
  field?: CartField;
  /** Number of the order placed by checkout (only on success). */
  orderNumber?: string;
  /** Time of the response, so the UI can react even to a repeated identical message. */
  at: number;
}

export const INITIAL_CART_ACTION_STATE: CartActionState = { status: "idle", message: "", at: 0 };
