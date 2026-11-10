// Creates own placeholder images public/images/products/{cpu,gpu,ram,disk}.webp
// from simple inline SVG drawings. Uses sharp (installed together with Next.js).
// Usage: node scripts/generate-images.mjs

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "images", "products");
mkdirSync(outDir, { recursive: true });

const card = (color, shape, label) => `
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#eef1f7"/>
  <rect x="14" y="14" width="372" height="372" rx="28" fill="none" stroke="${color}" stroke-width="8"/>
  ${shape}
  <text x="200" y="358" font-family="Arial, Helvetica, sans-serif" font-size="38" font-weight="700"
        fill="${color}" text-anchor="middle">${label}</text>
</svg>`;

const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");

const IMAGES = {
  cpu: card(
    "#1f4e8c",
    `${repeat(7, (i) => `<rect x="${112 + i * 28}" y="58" width="10" height="34" fill="#8aa3c7"/>`)}
     ${repeat(7, (i) => `<rect x="${112 + i * 28}" y="258" width="10" height="34" fill="#8aa3c7"/>`)}
     ${repeat(6, (i) => `<rect x="64" y="${104 + i * 28}" width="34" height="10" fill="#8aa3c7"/>`)}
     ${repeat(6, (i) => `<rect x="302" y="${104 + i * 28}" width="34" height="10" fill="#8aa3c7"/>`)}
     <rect x="98" y="92" width="204" height="166" rx="14" fill="#1f4e8c"/>
     <rect x="140" y="128" width="120" height="94" rx="8" fill="#d6e2f3"/>`,
    "CPU",
  ),
  gpu: card(
    "#16704f",
    `<rect x="44" y="104" width="312" height="146" rx="16" fill="#16704f"/>
     <circle cx="132" cy="177" r="52" fill="#d3eee2"/><circle cx="132" cy="177" r="14" fill="#16704f"/>
     <circle cx="268" cy="177" r="52" fill="#d3eee2"/><circle cx="268" cy="177" r="14" fill="#16704f"/>
     <rect x="74" y="250" width="210" height="22" fill="#c8a031"/>`,
    "GPU",
  ),
  ram: card(
    "#9b2f2f",
    `<rect x="36" y="128" width="328" height="104" rx="8" fill="#9b2f2f"/>
     ${repeat(6, (i) => `<rect x="${58 + i * 50}" y="146" width="38" height="56" fill="#f2d4d4"/>`)}
     ${repeat(22, (i) => `<rect x="${46 + i * 14}" y="232" width="8" height="22" fill="#c8a031"/>`)}`,
    "RAM",
  ),
  disk: card(
    "#5b3f8f",
    `<rect x="82" y="66" width="236" height="226" rx="20" fill="#5b3f8f"/>
     <circle cx="200" cy="168" r="74" fill="#e4dcf3"/><circle cx="200" cy="168" r="15" fill="#5b3f8f"/>
     <rect x="198" y="226" width="86" height="12" rx="6" fill="#c8a031" transform="rotate(-35 198 232)"/>`,
    "DYSK",
  ),
};

for (const [name, svg] of Object.entries(IMAGES)) {
  const file = join(outDir, `${name}.webp`);
  await sharp(Buffer.from(svg)).webp({ quality: 85 }).toFile(file);
  console.log(`Wrote ${file}`);
}
