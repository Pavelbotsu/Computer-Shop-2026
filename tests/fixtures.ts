import type { Product, ProductType } from "@/lib/products/types";

let counter = 0;

/** Valid product with sensible defaults; override fields per test case. */
export function product(overrides: Partial<Product> & Pick<Product, "id">): Product {
  counter += 1;
  const type: ProductType = overrides.type ?? "cpu";
  return {
    code: `TST${String(counter).padStart(7, "0")}`,
    name: `Produkt ${overrides.id}`,
    type,
    price: 19999,
    amount: 3,
    description: "Opis testowy",
    date: "2026-10-01T10:00:00.000Z",
    image: `/images/products/${type}.webp`,
    ...overrides,
  };
}

/**
 * Name-order compatibility fixture from the lab instruction (kept for the
 * database adapter tests in Lab 08) plus two Unicode spellings of "Ą".
 */
export const NAME_FIXTURE: ReadonlyArray<{ id: number; name: string }> = [
  { id: 2, name: "ALFA" },
  { id: 1, name: "alfa" },
  { id: 3, name: "Beta" },
  { id: 4, name: "Zeta" },
  { id: 5, name: "Alfa" },
  { id: 6, name: "Łącznik" },
  { id: 8, name: "Ą" }, // A + combining ogonek (NFD)
  { id: 7, name: "Ą" }, // precomposed Ą (NFC)
];

/**
 * Order produced by the rule from the instruction:
 * "ALFA", "alfa", "Alfa" share key "alfa" → tie by id (1, 2, 5);
 * "beta" (3), "zeta" (4); "ą" = C4 85 and "ł" = C5 82 are after ASCII bytes;
 * both spellings of "Ą" normalise to the same key → tie by id (7, 8).
 * Without the "Ą" entries the order is 1, 2, 5, 3, 4, 6.
 */
export const NAME_FIXTURE_EXPECTED = [1, 2, 5, 3, 4, 7, 8, 6];
