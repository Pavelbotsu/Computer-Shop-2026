import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { requireEnvUrl } from "./prisma/create-client";

// One Prisma client (and one pg pool) per server process. It is kept on globalThis because
// `next dev` re-evaluates modules on every change - a module-level variable alone would leak
// a new connection pool on each reload. The client is created lazily on first use, so merely
// importing this module (e.g. while `next build` collects page data) needs no DATABASE_URL.
// Never call $disconnect() per request: the pool is reused for the lifetime of the process.
//
// Lab 10 (Vercel): the pool is per *function instance*, not global - N warm instances can hold
// N x DATABASE_POOL_MAX connections. The limit is therefore small and configurable, and the
// pool is registered with attachDatabasePool() so Fluid Compute closes idle clients before an
// instance is suspended (outside Vercel the call is a no-op).
const globalForPrisma = globalThis as typeof globalThis & { __shopPrisma?: PrismaClient };

const DEFAULT_POOL_MAX = 5;

/** DATABASE_POOL_MAX as an integer 1..20; anything else is a configuration error, not a silent default. */
export function poolMaxFromEnv(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return DEFAULT_POOL_MAX;
  const value = /^\d{1,2}$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
  if (!Number.isSafeInteger(value) || value < 1 || value > 20) {
    throw new Error("DATABASE_POOL_MAX must be an integer between 1 and 20.");
  }
  return value;
}

function createAppClient(): PrismaClient {
  const pool = new Pool({
    connectionString: requireEnvUrl("DATABASE_URL"),
    max: poolMaxFromEnv(process.env.DATABASE_POOL_MAX),
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  });
  attachDatabasePool(pool);
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

export function getDb(): PrismaClient {
  globalForPrisma.__shopPrisma ??= createAppClient();
  return globalForPrisma.__shopPrisma;
}
