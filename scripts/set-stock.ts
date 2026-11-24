// Local, controlled change of one product's stock (Lab 08 persistence check).
//   npm run stock:set -- <id> <amount>
//   npm run stock:set -- <id> <amount> --skip-validation   demo only: lets the DB CHECK reject bad values
// Runs outside Next.js: loads .env itself, creates its own client and always disconnects.
import "dotenv/config";

import { createPrismaClient, requireEnvUrl } from "@/lib/prisma/create-client";
import { setProductAmount } from "@/lib/products/stock";

// Whole-string integer patterns: "12abc", "1.5", "" and "1e3" are rejected before Number().
const INTEGER = /^-?(0|[1-9][0-9]*)$/;

function parseArgs(argv: string[]): { id: number; amount: number; validate: boolean } {
  const validate = !argv.includes("--skip-validation");
  const [rawId, rawAmount] = argv.filter((arg) => !arg.startsWith("--"));
  if (rawId === undefined || rawAmount === undefined || !INTEGER.test(rawId) || !INTEGER.test(rawAmount)) {
    throw new Error("Usage: npm run stock:set -- <id> <amount> [--skip-validation]  (both integers)");
  }
  return { id: Number(rawId), amount: Number(rawAmount), validate };
}

async function main(): Promise<void> {
  const { id, amount, validate } = parseArgs(process.argv.slice(2));
  const prisma = createPrismaClient(requireEnvUrl("DATABASE_URL"));
  try {
    const change = await setProductAmount(prisma, id, amount, { validate });
    console.log(`Product ${change.id}: amount ${change.before} -> ${change.after} (1 row updated).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Stock update failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
