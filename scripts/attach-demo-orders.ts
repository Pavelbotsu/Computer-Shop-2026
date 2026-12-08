// LOCAL demo tool (Lab 09 history extension) - not an application feature, not reachable over HTTP.
// Moves the fixture orders of a fictional user to a real account that has signed in with GitHub,
// so the order history can be shown on a real session; --detach moves them back.
//   npm run orders:attach -- a you@example.com          fixture orders of user A -> your account
//   npm run orders:attach -- b friend@example.com        fixture orders of user B -> second account
//   npm run orders:attach -- a you@example.com --detach  back to the fictional user
// Only orders with the fixed fixture numbers (prisma/seed-demo.ts) are touched.
import "dotenv/config";

import { createPrismaClient, requireEnvUrl } from "@/lib/prisma/create-client";
import { DEMO_ORDERS, DEMO_OWNERS } from "@/prisma/seed-demo";

async function main(): Promise<void> {
  const args = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  const detach = process.argv.includes("--detach");
  const [fixture, email] = args;
  if ((fixture !== "a" && fixture !== "b") || !email) {
    throw new Error("Usage: npm run orders:attach -- <a|b> <github-account-email> [--detach]");
  }

  const prisma = createPrismaClient(requireEnvUrl("DATABASE_URL"));
  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, accounts: { where: { providerId: "github" }, select: { id: true } } },
    });
    if (!user || user.accounts.length === 0) {
      throw new Error(`No user with e-mail ${email} who has signed in with GitHub. Sign in once in the app first.`);
    }

    const fixtureUserId = DEMO_OWNERS[fixture];
    const numbers = DEMO_ORDERS.filter((order) => order.owner === fixture).map((order) => order.number);
    const [from, to] = detach ? [user.id, fixtureUserId] : [fixtureUserId, user.id];

    const { count } = await prisma.order.updateMany({ where: { number: { in: numbers }, userId: from }, data: { userId: to } });
    console.log(
      `${detach ? "Detached" : "Attached"} ${count} of ${numbers.length} fixture orders (${numbers.join(", ")}) ` +
        `${detach ? "from" : "to"} ${user.name} <${email}>.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("orders:attach failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
