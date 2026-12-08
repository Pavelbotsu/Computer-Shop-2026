// All Better Auth endpoints (/api/auth/sign-in/social, /api/auth/callback/github, /api/auth/get-session,
// /api/auth/sign-out, ...). OAuth state, origin and CSRF checks are done by the library.
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

export const { GET, POST } = toNextJsHandler(auth);
