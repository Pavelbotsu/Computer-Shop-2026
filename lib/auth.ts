import "server-only";

import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/lib/db";
import { readAuthEnv } from "./auth-env";
import { sharedAuthOptions } from "./auth-options";

/**
 * Runtime Better Auth instance. Reuses the application's single Prisma client (PrismaPg adapter,
 * lib/db.ts) - no second client for authentication. The environment is validated here, so a missing
 * GitHub secret stops the server with a clear list instead of failing inside the OAuth redirect.
 */
export const auth = betterAuth({
  ...sharedAuthOptions(readAuthEnv()),
  database: prismaAdapter(getDb(), { provider: "postgresql" }),
  // Lets auth calls made from Server Actions set cookies through next/headers.
  plugins: [nextCookies()],
});
