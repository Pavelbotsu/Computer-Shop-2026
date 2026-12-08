// Deterministic generator of data/products.json (100 products).
// Usage: node scripts/generate-products.mjs [seed]     default seed: 1401
// The same seed always gives a byte-identical file.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COUNT = 100;
const seedArg = process.argv[2] ?? "1401";
const seed = Number(seedArg);
if (!Number.isSafeInteger(seed)) throw new Error(`Seed must be an integer, got "${seedArg}"`);

// mulberry32 — a small, well-known seeded pseudo-random generator.
function mulberry32(state) {
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rnd = mulberry32(seed);
const between = (min, max) => min + Math.floor(rnd() * (max - min + 1));
const choose = (list) => list[between(0, list.length - 1)];

const SPEC = {
  cpu: {
    brands: ["Procesor", "CPU", "Procesor desktopowy"],
    models: ["Ryzen 5 7600", "Ryzen 9 7900X", "Ryzen 9 9950X", "Core Ultra 5 245K", "Core Ultra 7 265K", "Ryzen 9 5900X"],
    extras: ["BOX", "OEM", "z chłodzeniem", "wersja specjalna"],
    zloty: [399, 3499],
    description: "Procesor do komputerów stacjonarnych. Gwarancja producenta 36 miesięcy.",
  },
  gpu: {
    brands: ["Karta graficzna", "GPU", "Grafika"],
    models: ["GeForce RTX 5060 Ti", "GeForce RTX 5070", "GeForce RTX 5080", "Radeon RX 9060 XT", "Radeon RX 9070", "Arc B570"],
    extras: ["OC", "Gaming", "Biała edycja", "dwa wentylatory"],
    zloty: [999, 7499],
    description: "Karta graficzna do gier i pracy twórczej. Obsługa śledzenia promieni.",
  },
  ram: {
    brands: ["Pamięć RAM", "Moduł pamięci", "RAM"],
    models: ["DDR5 16 GB 5200 MHz", "DDR5 32 GB 6000 MHz", "DDR5 64 GB 6400 MHz", "DDR4 8 GB 3200 MHz", "DDR4 32 GB 3600 MHz"],
    extras: ["CL30", "RGB", "zestaw dwóch modułów", "niskoprofilowa"],
    zloty: [99, 1799],
    description: "Pamięć operacyjna o niskich opóźnieniach. Dożywotnia gwarancja.",
  },
  disk: {
    brands: ["Dysk SSD", "Dysk HDD", "Dysk zewnętrzny"],
    models: ["NVMe 500 GB", "NVMe 1 TB", "NVMe 2 TB", "SATA 1 TB", "4 TB 5400 obr./min", "8 TB 7200 obr./min"],
    extras: ["Gen4", "Gen5", "z radiatorem", "szyfrowanie sprzętowe"],
    zloty: [119, 2899],
    description: "Nośnik danych o wysokiej trwałości. Niskie zużycie energii.",
  },
};
const TYPES = Object.keys(SPEC);

// Real images (Wikimedia Commons, see README): an exact photo or badge for a model,
// otherwise a brand logo, otherwise the category placeholder.
const MODEL_IMAGES = {
  "Core Ultra 5 245K": "/images/products/intel-core-ultra-5.webp",
  "Core Ultra 7 265K": "/images/products/intel-core-ultra-7.webp",
  "Ryzen 5 7600": "/images/products/amd-ryzen-5-7600.webp",
  "Ryzen 9 7900X": "/images/products/amd-ryzen-9-7900x.webp",
  "Ryzen 9 5900X": "/images/products/amd-ryzen-9-5900x.webp",
  "Ryzen 9 9950X": "/images/products/amd-ryzen-9-9950x.webp",
};
const BRAND_IMAGES = [["Radeon", "/images/products/amd-radeon-graphics.webp"]];

function imageFor(type, model) {
  if (MODEL_IMAGES[model]) return MODEL_IMAGES[model];
  const brand = BRAND_IMAGES.find(([prefix]) => model.startsWith(prefix));
  return brand ? brand[1] : `/images/products/${type}.webp`;
}

const CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const FROM = Date.UTC(2024, 0, 1);
const TO = Date.UTC(2026, 9, 1);

const codes = new Set();
function nextCode() {
  for (;;) {
    let code = "";
    for (let i = 0; i < 10; i++) code += CODE_CHARS[between(0, CODE_CHARS.length - 1)];
    if (!codes.has(code)) {
      codes.add(code);
      return code;
    }
  }
}

function caseVariant(text) {
  const variant = choose(["keep", "keep", "keep", "upper", "lower"]);
  if (variant === "upper") return text.toUpperCase();
  if (variant === "lower") return text.toLowerCase();
  return text;
}

const products = [];
for (let id = 1; id <= COUNT; id++) {
  // Round robin over categories: each category gets exactly 25 products.
  const type = TYPES[(id - 1) % TYPES.length];
  const spec = SPEC[type];
  // Same draw order as before (brand, model, extra), so the data set stays the same.
  const brand = choose(spec.brands);
  const model = choose(spec.models);
  const extra = choose(spec.extras);
  const name = caseVariant(`${brand} ${model} ${extra}`);
  const price = between(spec.zloty[0], spec.zloty[1]) * 100 + choose([0, 0, 1, 49, 99]);
  products.push({
    id,
    code: nextCode(),
    name,
    type,
    price,
    amount: rnd() < 0.2 ? 0 : between(1, 80),
    description: spec.description,
    date: new Date(FROM + Math.floor(rnd() * (TO - FROM))).toISOString(),
    image: imageFor(type, model),
  });
}

// Fixed edge cases, independent of random draws:
// 1. zero stock in gpu, ram and disk; every CPU is in stock, so the catalog filter
//    ?type=cpu&stock=unavailable is a valid query with an empty result (Lab 07),
for (let i = 1; i < TYPES.length; i++) products[i].amount = 0;
for (const product of products) {
  if (product.type === "cpu" && product.amount === 0) product.amount = 1 + (product.id % 9);
}
// 2. two identical names with different ids (same category: ids 10 and 50 are both gpu),
products[49].name = products[9].name;
// 3. a name with Polish letters written in decomposed Unicode (NFD),
products[14].name = "Pamięć RAM DDR5 32 GB żółta seria Łódź".normalize("NFD");
// 4. a name equal to another one except for letter case.
products[22].name = products[2].name.toUpperCase() === products[2].name
  ? products[2].name.toLowerCase()
  : products[2].name.toUpperCase();

const outFile = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "products.json");
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(products, null, 2)}\n`, "utf8");
console.log(`Generated ${products.length} products with seed ${seed} → ${outFile}`);
