const PLN = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });

const DATE_UTC = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
});

/** Integer grosze → złoty string, e.g. 129999 → "1299,99 zł". Only formatting divides by 100. */
export function formatPrice(grosze: number): string {
  return PLN.format(grosze / 100);
}

/** ISO UTC timestamp → Polish date shown in UTC, so server and browser always print the same text. */
export function formatDate(iso: string): string {
  return `${DATE_UTC.format(new Date(iso))} UTC`;
}
