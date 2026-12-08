// Better Auth settings shared by the runtime instance (lib/auth.ts), the CLI config (auth.ts) and the
// integration tests. No database adapter and no `server-only` here: each caller adds its own.
import type { BetterAuthOptions } from "better-auth";
import type { AuthEnv } from "./auth-env";

export function sharedAuthOptions(env: AuthEnv) {
  return {
    appName: "Computer Shop 2026",
    baseURL: env.baseURL,
    basePath: "/api/auth", // GitHub callback: <baseURL>/api/auth/callback/github
    secret: env.secret,
    socialProviders: {
      github: {
        clientId: env.github.clientId,
        clientSecret: env.github.clientSecret,
        // Explicit, minimal scopes: profile + e-mail addresses. Never repo access.
        // (These are also the library defaults; disableDefaultScope keeps the list in one visible place.)
        disableDefaultScope: true,
        scope: ["read:user", "user:email"],
      },
    },
    session: {
      // Sessions live in PostgreSQL. The cookie cache stays OFF: every getSession() reads the
      // "session" table, so signing out / revoking a session takes effect on the very next request.
      cookieCache: { enabled: false },
    },
    // Defaults kept on purpose: OAuth `state` + PKCE, origin/CSRF checks for state-changing auth
    // endpoints, HttpOnly + SameSite=Lax cookies (Secure on https). Never disableCSRFCheck/disableOriginCheck.
  } satisfies BetterAuthOptions;
}
