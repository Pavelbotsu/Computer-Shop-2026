import "server-only";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/**
 * Session of the CURRENT request, verified on the server: Better Auth checks the cookie signature and
 * looks the token up in the "session" table (cookie cache is off), including its expiry.
 * Call it while handling a request - never at module initialisation, never cached in a global.
 */
export async function getCurrentSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** Fields of the signed-in user that views may show. No tokens, no session id, no auth records. */
export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getCurrentSession();
  if (!session) return null;
  const { id, name, email, image } = session.user;
  return { id, name, email, image: image ?? null };
}
