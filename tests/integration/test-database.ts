// Helpers for integration tests against the separate test database (TEST_DATABASE_URL).
import "dotenv/config";

import type { PrismaClient } from "@/lib/generated/prisma/client";
import { createPrismaClient, requireEnvUrl } from "@/lib/prisma/create-client";

/**
 * Refuses any URL that could point at real data: the database must be local, its name must end
 * with "_test" and it must differ from DATABASE_URL. Called before every destructive operation.
 */
export function assertSafeTestDatabaseUrl(url: string): URL {
  const parsed = new URL(url);
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const appUrl = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;

  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname)) {
    throw new Error(`Refusing to touch a non-local test database host "${parsed.hostname}".`);
  }
  if (!/_test$/.test(name)) {
    throw new Error(`Refusing to use database "${name}" for tests: its name must end with "_test".`);
  }
  if (appUrl && appUrl.hostname === parsed.hostname && appUrl.port === parsed.port && appUrl.pathname === parsed.pathname) {
    throw new Error("TEST_DATABASE_URL points at the same database as DATABASE_URL.");
  }
  return parsed;
}

export function testDatabaseUrl(): string {
  const url = requireEnvUrl("TEST_DATABASE_URL");
  assertSafeTestDatabaseUrl(url);
  return url;
}

export function createTestClient(): PrismaClient {
  return createPrismaClient(testDatabaseUrl());
}

export interface DatabaseRejection {
  /** PostgreSQL SQLSTATE: 23514 check_violation, 23505 unique_violation, 23503 foreign_key_violation. */
  sqlState: string;
  message: string;
}

/**
 * Awaits an operation that must be rejected BY POSTGRESQL and returns the SQLSTATE and message.
 * Prisma 7 + PrismaPg exposes the driver error under meta.driverAdapterError.cause.
 */
export async function databaseRejection(operation: Promise<unknown>): Promise<DatabaseRejection> {
  try {
    await operation;
  } catch (error) {
    const cause = (error as { meta?: { driverAdapterError?: { cause?: Record<string, unknown> } } }).meta
      ?.driverAdapterError?.cause;
    const sqlState = cause?.originalCode;
    if (typeof sqlState !== "string") throw error; // not a database rejection - surface it
    return { sqlState, message: String(cause?.originalMessage ?? "") };
  }
  throw new Error("Expected the database to reject the operation, but it succeeded.");
}

/** Empties the catalog tables of the TEST database (and everything that references them). */
export async function truncateCatalog(prisma: PrismaClient): Promise<void> {
  const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`select current_database() as db`;
  if (!db.endsWith("_test")) throw new Error(`Refusing to truncate tables in "${db}".`);
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "Product", "Category" RESTART IDENTITY CASCADE`);
}
