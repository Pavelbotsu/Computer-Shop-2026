// TEST-ONLY Better Auth instance: the same shared options as the app (lib/auth-options.ts), bound to
// the *_test database, plus the official `testUtils` plugin. testUtils creates real rows in the
// "session" table through Better Auth's internal adapter and signs the cookie with the secret below,
// so getSession() in the protected layer runs exactly as for a GitHub sign-in.
// It is never imported by application code (tests/auth-isolation.test.ts checks that), so it cannot
// become a public way around the login.
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import type { PrismaClient } from "@/lib/generated/prisma/client";
import { readAuthEnv } from "@/lib/auth-env";
import { sharedAuthOptions } from "@/lib/auth-options";

export const TEST_AUTH_ENV = readAuthEnv({
  BETTER_AUTH_SECRET: "tests-only-Xq7Lm2Rv9Pz4Wk8Ns1Bd6Hf3Jc5Ty0Ga",
  BETTER_AUTH_URL: "http://localhost:3000",
  GITHUB_CLIENT_ID: "tests-only-client-id",
  GITHUB_CLIENT_SECRET: "tests-only-client-secret",
});

export function createTestAuth(prisma: PrismaClient) {
  return betterAuth({
    ...sharedAuthOptions(TEST_AUTH_ENV),
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    plugins: [testUtils()],
  });
}

export type TestAuth = ReturnType<typeof createTestAuth>;

/** Signs the user in through the library and returns the request headers a browser would send. */
export async function signedInHeaders(auth: TestAuth, userId: string) {
  const ctx = await auth.$context;
  const login = await ctx.test.login({ userId });
  return { headers: login.headers, token: login.token, sessionId: login.session.id };
}
