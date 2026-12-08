import type { Metadata } from "next";
import Link from "next/link";
import SignInPrompt from "@/components/auth/SignInPrompt";
import { formatDate, formatPrice } from "@/lib/format";
import { myOrders } from "@/lib/orders/my-orders";
import { ORDER_STATUS_LABELS } from "@/lib/orders/order-status";

export const metadata: Metadata = { title: "Historia zamówień" };

// Private page (history extension): only the session owner's orders, with values stored at purchase.
export default async function OrderHistoryPage() {
  const orders = await myOrders.list();

  if (!orders) {
    return (
      <SignInPrompt
        title="Historia zamówień"
        text="Historia zamówień jest dostępna po zalogowaniu."
        returnTo="/order-history"
      />
    );
  }

  return (
    <section aria-labelledby="history-title">
      <h1 id="history-title">Historia zamówień</h1>
      {orders.length === 0 ? (
        <p className="notice" role="status">
          Nie masz jeszcze zamówień. <Link href="/product-list">Przejdź do katalogu</Link>.
        </p>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0">
          {orders.map((order) => (
            <li key={order.number} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
              <div>
                <h2 className="m-0 text-lg">
                  <Link href={`/order-history/${order.number}`}>{order.number}</Link>
                </h2>
                <p className="m-0 text-sm text-muted">
                  <time dateTime={order.placedAt}>{formatDate(order.placedAt)}</time> · {ORDER_STATUS_LABELS[order.status]} ·{" "}
                  {order.itemCount} szt.
                </p>
              </div>
              <p className="m-0 text-lg font-bold">{formatPrice(order.totalGrosze)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
