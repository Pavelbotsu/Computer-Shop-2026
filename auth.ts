// Better Auth CLI configuration ONLY (not imported by the app):
//   npx --no-install auth generate --config ./auth.ts --adapter prisma --output auth.prisma
// The CLI runs outside Next.js, so it loads .env itself and must not import `server-only` modules or
// the application's database client. The runtime instance is lib/auth.ts.
import "dotenv/config";

import { betterAuth } from "better-auth";
import { readAuthEnv } from "./lib/auth-env";
import { sharedAuthOptions } from "./lib/auth-options";

export const auth = betterAuth(sharedAuthOptions(readAuthEnv()));
