// Browser-side Better Auth client. Talks to /api/auth on the same origin; it holds no secrets.
// The session it reports is only a UI hint - every protected read and mutation re-checks the
// session on the server (lib/session.ts).
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();
export const { signIn, signOut, useSession } = authClient;
