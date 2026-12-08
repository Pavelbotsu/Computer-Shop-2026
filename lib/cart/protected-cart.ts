import "server-only";

// Protected cart layer (Lab 09). THE place where the cart owner is decided:
//   owner = session.user.id of the session verified for the CURRENT request.
// No operation exposed to the browser accepts a user id, cart id or price; the data module
// (cart-service.ts) only ever receives the id resolved here.
import type { PrismaClient } from "@/lib/generated/prisma/client";
import { logServerError } from "@/lib/log";
import { checkoutForUser } from "@/lib/orders/checkout";
import { addProductForUser, getCartForUser, removeItemForUser, setQuantityForUser } from "./cart-service";
import { failure, type CartResult, type CartView } from "./cart-types";

export interface ProtectedCartDeps {
  /** Application database (getter, so the shared client is created lazily). */
  db: () => PrismaClient;
  /**
   * Id of the user whose session the current request carries, or null. Must be evaluated per call
   * (it reads the request headers) - never cached across requests, never kept in a global.
   */
  getSessionUserId: () => Promise<string | null>;
}

/** Session id lookup against Better Auth: cookie signature + "session" row + expiry. */
export async function sessionUserIdFromHeaders(
  auth: { api: { getSession(input: { headers: Headers }): Promise<{ user: { id: string } } | null> } },
  headers: Headers,
): Promise<string | null> {
  const session = await auth.api.getSession({ headers });
  return session?.user.id ?? null;
}

const UNAUTHENTICATED_MESSAGE = "Zaloguj się, aby korzystać z koszyka.";
const SERVER_ERROR_MESSAGE = "Nie udało się zapisać zmian. Spróbuj ponownie za chwilę.";

export function createProtectedCart({ db, getSessionUserId }: ProtectedCartDeps) {
  /**
   * Runs a mutation for the verified owner. Expected problems come back as CartResult values;
   * an unexpected failure (e.g. database down) is logged on the server and reported as a generic
   * SERVER_ERROR - never as success, never with the raw ORM message.
   */
  async function asOwner<T>(operation: (userId: string) => Promise<CartResult<T>>): Promise<CartResult<T>> {
    try {
      const userId = await getSessionUserId();
      if (!userId) return failure("UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE);
      return await operation(userId);
    } catch (error) {
      logServerError("cart.mutation", error);
      return failure("SERVER_ERROR", SERVER_ERROR_MESSAGE);
    }
  }

  return {
    /**
     * getMyCart: null when there is no valid session (the page shows a sign-in prompt).
     * Database errors are NOT turned into an empty cart - they propagate to the page's error boundary.
     */
    async getMyCart(): Promise<CartView | null> {
      const userId = await getSessionUserId();
      if (!userId) return null;
      return getCartForUser(db(), userId);
    },
    addProduct: (productId: unknown) => asOwner((userId) => addProductForUser(db(), userId, productId)),
    setQuantity: (itemId: unknown, quantity: unknown) => asOwner((userId) => setQuantityForUser(db(), userId, itemId, quantity)),
    removeItem: (itemId: unknown) => asOwner((userId) => removeItemForUser(db(), userId, itemId)),
    /** Checkout extension: places the order for the session owner's cart only. */
    checkout: (requestKey: unknown) => asOwner((userId) => checkoutForUser(db(), userId, requestKey)),
  };
}

export type ProtectedCart = ReturnType<typeof createProtectedCart>;
