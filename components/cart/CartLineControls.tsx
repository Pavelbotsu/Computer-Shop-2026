"use client";

// Quantity change and removal for one cart line. Only itemId and quantity are sent; the server
// resolves the owner from the session and applies the change only to the user's own line.
import { useActionState } from "react";
import { INITIAL_CART_ACTION_STATE } from "@/lib/cart/action-state";
import { removeItemAction, setQuantityAction } from "@/lib/cart/actions";

export default function CartLineControls({ itemId, quantity, max, label }: { itemId: number; quantity: number; max: number; label: string }) {
  const [quantityState, quantityAction, savingQuantity] = useActionState(setQuantityAction, INITIAL_CART_ACTION_STATE);
  const [removeState, removeAction, removing] = useActionState(removeItemAction, INITIAL_CART_ACTION_STATE);
  const inputId = `quantity-${itemId}`;
  const errorId = `quantity-error-${itemId}`;
  const quantityError = quantityState.status === "error" ? quantityState.message : null;

  return (
    <div className="flex flex-wrap items-start gap-3">
      <form action={quantityAction} className="flex flex-wrap items-end gap-2" noValidate>
        <input type="hidden" name="itemId" value={itemId} />
        <div className="flex flex-col gap-1">
          <label htmlFor={inputId} className="text-sm font-semibold">
            Ilość <span className="sr-only">({label})</span>
          </label>
          <input
            id={inputId}
            name="quantity"
            type="number"
            inputMode="numeric"
            min={1}
            max={Math.max(1, Math.min(99, max))}
            step={1}
            defaultValue={quantity}
            key={quantity /* reset the field when the server value changes */}
            aria-invalid={quantityError ? true : undefined}
            aria-describedby={quantityError ? errorId : undefined}
            className="w-20 rounded-md border border-muted bg-surface px-2 py-1"
          />
        </div>
        <button type="submit" disabled={savingQuantity} aria-busy={savingQuantity}>
          {savingQuantity ? "Zapisywanie…" : "Zmień"}
        </button>
      </form>
      <form action={removeAction}>
        <input type="hidden" name="itemId" value={itemId} />
        <button type="submit" disabled={removing} aria-busy={removing}>
          {removing ? "Usuwanie…" : "Usuń"}
        </button>
      </form>
      {quantityError && (
        <p id={errorId} role="alert" className="m-0 w-full text-sm text-danger">
          {quantityError}
        </p>
      )}
      {removeState.status === "error" && (
        <p role="alert" className="m-0 w-full text-sm text-danger">
          {removeState.message}
        </p>
      )}
    </div>
  );
}
