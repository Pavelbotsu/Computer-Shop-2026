// Shared settings of the browser test (Lab 10 extension). The app under test runs as a real
// production build (`next start`) against its own throwaway database computer_shop_e2e_test.
import "dotenv/config";

import type { PrismaClient } from "@/lib/generated/prisma/client";
import { createPrismaClient, requireEnvUrl } from "@/lib/prisma/create-client";
import { assertSafeTestDatabaseUrl, withDatabaseName } from "@/scripts/lib/scratch-database";

export const E2E_PORT = 3100;
export const BASE_URL = `http://localhost:${E2E_PORT}`;
export const AUTH_DIR = "tests/e2e/.auth";

export const USERS = {
  a: { id: "e2e_user_a", name: "Użytkownik E2E A", email: "e2e.a@example.com", state: `${AUTH_DIR}/a.json` },
  b: { id: "e2e_user_b", name: "Użytkownik E2E B", email: "e2e.b@example.com", state: `${AUTH_DIR}/b.json` },
} as const;

/** Local *_test database next to TEST_DATABASE_URL - never the app database, never a remote host. */
export function e2eDatabaseUrl(): string {
  const url = withDatabaseName(requireEnvUrl("TEST_DATABASE_URL"), "computer_shop_e2e_test");
  assertSafeTestDatabaseUrl(url);
  return url;
}

export function createE2eClient(): PrismaClient {
  return createPrismaClient(e2eDatabaseUrl());
}

/** Cart lines of one user straight from the database - the test checks data, not only the UI. */
export function cartLines(prisma: PrismaClient, userId: string) {
  return prisma.cartItem.findMany({
    where: { cart: { userId } },
    select: { id: true, productId: true, quantity: true },
    orderBy: { productId: "asc" },
  });
}
