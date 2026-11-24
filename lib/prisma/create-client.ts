import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

/**
 * Creates a Prisma client that talks to PostgreSQL through the `pg` driver adapter.
 * Deliberately free of `server-only`, so tsx scripts (seed, stock update) and integration
 * tests can create their own client. Callers own the instance and must `$disconnect()` it;
 * the Next.js application uses the shared instance from lib/db.ts instead.
 */
export function createPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/** Reads a required connection URL from the environment and fails loudly when it is missing. */
export function requireEnvUrl(name: "DATABASE_URL" | "TEST_DATABASE_URL"): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. Copy .env.example to .env and fill in the database settings.`);
  }
  return value;
}
