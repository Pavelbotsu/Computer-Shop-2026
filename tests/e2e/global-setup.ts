// Prepares the browser test: an EMPTY e2e database built from the committed migrations, the
// catalog seed, two fictional users and one real Better Auth session for each of them.
//
// Sessions come from the official `testUtils` plugin of a TEST-ONLY Better Auth instance
// (tests/integration/test-auth.ts): real rows in "session", cookies signed with the test secret.
// The application is started with that same test secret (playwright.config.ts), so it verifies
// those cookies exactly like cookies from a GitHub sign-in. Nothing in the application changes and
// no sign-in bypass exists in the deployed code.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { validateProducts } from "@/lib/products/validation";
import { seedCatalog } from "@/prisma/seed-catalog";
import { recreateFromMigrations } from "@/scripts/lib/scratch-database";
import { createTestAuth, signedInHeaders } from "../integration/test-auth";
import { AUTH_DIR, createE2eClient, e2eDatabaseUrl, USERS } from "./support";

export default async function globalSetup(): Promise<void> {
  await recreateFromMigrations(e2eDatabaseUrl());

  const prisma = createE2eClient();
  try {
    const products = validateProducts(JSON.parse(readFileSync("data/products.json", "utf8")));
    await seedCatalog(prisma, products);

    const auth = createTestAuth(prisma);
    mkdirSync(AUTH_DIR, { recursive: true });
    for (const user of Object.values(USERS)) {
      await prisma.user.create({ data: { id: user.id, name: user.name, email: user.email, emailVerified: true } });
      const { headers } = await signedInHeaders(auth, user.id);
      const cookies = (headers.get("cookie") ?? "").split(/;\s*/).filter(Boolean).map((pair) => {
        const index = pair.indexOf("=");
        return {
          name: pair.slice(0, index),
          value: pair.slice(index + 1),
          domain: "localhost",
          path: "/",
          expires: Math.floor(Date.now() / 1000) + 3600,
          httpOnly: true,
          secure: false,
          sameSite: "Lax" as const,
        };
      });
      if (cookies.length === 0) throw new Error("testUtils returned no session cookie");
      writeFileSync(user.state, JSON.stringify({ cookies, origins: [] }));
    }
  } finally {
    await prisma.$disconnect();
  }
}
