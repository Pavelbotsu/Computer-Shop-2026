import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SignInPrompt from "@/components/auth/SignInPrompt";
import { formatDate, formatPrice } from "@/lib/format";
import { myOrders } from "@/lib/orders/my-orders";
import { ORDER_STATUS_LABELS } from "@/lib/orders/order-status";

export const metadata: Metadata = { title: "Zamówienie" };

// One order of the session owner. Another user's order number gives exactly the same "not found"
// as a number that does not exist - the page reveals nothing about other users.
export default async function OrderPage({ params, searchParams }: PageProps<"/order-history/[number]">) {
  const { number } = await params;
  const { placed } = await searchParams;
  const order = await myOrders.get(number);

  if (order === undefined) {
    return <SignInPrompt title="Zamówienie" text="Zaloguj się, aby zobaczyć swoje zamówienia." returnTo="/order-history" />;
  }
  if (order === null) notFound();

  return (
    <article aria-labelledby="order-title">
      <p>
        <Link href="/order-history">← Historia zamówień</Link>
      </p>
      <h1 id="order-title">Zamówienie {order.number}</h1>
      {placed === "1" && (
        <p className="notice" role="status">
          Dziękujemy! Zamówienie zostało złożone. Płatność nie jest jeszcze obsługiwana.
        </p>
      )}
      <p className="muted">
        <time dateTime={order.placedAt}>{formatDate(order.placedAt)}</time> · status: {ORDER_STATUS_LABELS[order.status]}
      </p>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Pozycje zamówienia (ceny z chwili zakupu)</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="py-2">Produkt</th>
            <th scope="col" className="py-2">Kod</th>
            <th scope="col" className="py-2 text-right">Cena</th>
            <th scope="col" className="py-2 text-right">Ilość</th>
            <th scope="col" className="py-2 text-right">Wartość</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.productCode} className="border-b border-border">
              <td className="py-2">
                {item.productId !== null ? <Link href={`/product-list/${item.productId}`}>{item.productName}</Link> : item.productName}
                {item.productId === null && <span className="ml-2 text-sm text-muted">(produkt usunięty z oferty)</span>}
              </td>
              <td className="py-2">
                <code>{item.productCode}</code>
              </td>
              <td className="py-2 text-right">{formatPrice(item.unitPrice)}</td>
              <td className="py-2 text-right">{item.quantity}</td>
              <td className="py-2 text-right">{formatPrice(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={4} className="py-2 text-right">
              Suma
            </th>
            <td className="py-2 text-right text-lg font-bold">{formatPrice(order.totalGrosze)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="muted text-sm">Ceny, nazwy i kody pochodzą z chwili zakupu i nie zmieniają się razem z ofertą sklepu.</p>
    </article>
  );
}
