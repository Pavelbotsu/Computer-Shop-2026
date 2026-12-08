const PLN = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });

const DATE_UTC = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
});

/**
 * Integer grosze → złoty string, e.g. 129999 → "1299,99 zł". Only formatting converts to złoty.
 * Accepts bigint for cart and order totals: the value is passed to Intl as an exact decimal string
 * ("1299.99"), so no amount is ever rounded through floating point.
 */
export function formatPrice(grosze: number | bigint): string {
  const value = BigInt(grosze);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const decimal = `${negative ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
  return PLN.format(decimal as Intl.StringNumericLiteral);
}

/** ISO UTC timestamp → Polish date shown in UTC, so server and browser always print the same text. */
export function formatDate(iso: string): string {
  return `${DATE_UTC.format(new Date(iso))} UTC`;
}
