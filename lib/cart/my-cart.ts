import "server-only";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { createProtectedCart, sessionUserIdFromHeaders } from "./protected-cart";

/**
 * The application's cart: the owner is the user of the session carried by the request being
 * handled (`headers()` is read on every call, inside the request - not when the module loads).
 */
export const myCart = createProtectedCart({
  db: getDb,
  getSessionUserId: async () => sessionUserIdFromHeaders(auth, await headers()),
});
