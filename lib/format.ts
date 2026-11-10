const PLN = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });

/** Integer grosze → złoty string, e.g. 129999 → "1299,99 zł". Only formatting divides by 100. */
export function formatPrice(grosze: number): string {
  return PLN.format(grosze / 100);
}
