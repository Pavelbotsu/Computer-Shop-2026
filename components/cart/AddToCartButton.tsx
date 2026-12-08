"use client";

// "Dodaj do koszyka" for the catalog and the product page. Disabling the button for a sold-out
// product is only a hint: addToCartAction re-checks the session, the product and its stock.
import Link from "next/link";
import { useActionState } from "react";
import { INITIAL_CART_ACTION_STATE } from "@/lib/cart/action-state";
import { addToCartAction } from "@/lib/cart/actions";

export default function AddToCartButton({ productId, available, returnTo }: { productId: number; available: boolean; returnTo: string }) {
  const [state, action, pending] = useActionState(addToCartAction, INITIAL_CART_ACTION_STATE);

  return (
    <form action={action} className="add-to-cart">
      <input type="hidden" name="productId" value={productId} />
      <button type="submit" disabled={!available || pending} aria-busy={pending}>
        {!available ? "Niedostępny" : pending ? "Dodawanie…" : "Dodaj do koszyka"}
      </button>
      <span role="status" aria-live="polite" className={state.status === "error" ? "text-danger text-sm" : "text-ok text-sm"}>
        {state.message}
        {state.status === "success" && (
          <>
            {" "}
            <Link href="/basket">Przejdź do koszyka</Link>
          </>
        )}
        {state.code === "UNAUTHENTICATED" && (
          <>
            {" "}
            <Link href={`/login?next=${encodeURIComponent(returnTo)}`}>Zaloguj się</Link>
          </>
        )}
      </span>
    </form>
  );
}
