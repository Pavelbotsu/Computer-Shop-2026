import "server-only";

import type { PrismaClient } from "@/lib/generated/prisma/client";
import { createPrismaClient, requireEnvUrl } from "./prisma/create-client";

// One Prisma client (and one pg pool) per server process. It is kept on globalThis because
// `next dev` re-evaluates modules on every change - a module-level variable alone would leak
// a new connection pool on each reload. The client is created lazily on first use, so merely
// importing this module (e.g. while `next build` collects page data) needs no DATABASE_URL.
// Never call $disconnect() per request: the pool is reused for the lifetime of the process.
const globalForPrisma = globalThis as typeof globalThis & { __shopPrisma?: PrismaClient };

export function getDb(): PrismaClient {
  globalForPrisma.__shopPrisma ??= createPrismaClient(requireEnvUrl("DATABASE_URL"));
  return globalForPrisma.__shopPrisma;
}
