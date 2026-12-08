import "server-only";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { sessionUserIdFromHeaders } from "@/lib/cart/protected-cart";
import { getDb } from "@/lib/db";
import type { PrismaClient } from "@/lib/generated/prisma/client";
import { getOrderForUser, listOrdersForUser, type OrderDetail, type OrderSummary } from "./order-history";

export interface ProtectedOrderDeps {
  db: () => PrismaClient;
  getSessionUserId: () => Promise<string | null>;
}

/** Order history of the session owner. `null` from list() means "not signed in". */
export function createProtectedOrders({ db, getSessionUserId }: ProtectedOrderDeps) {
  return {
    async list(): Promise<OrderSummary[] | null> {
      const userId = await getSessionUserId();
      return userId ? listOrdersForUser(db(), userId) : null;
    },
    /** `undefined` = not signed in, `null` = no such order of this user (also someone else's). */
    async get(number: unknown): Promise<OrderDetail | null | undefined> {
      const userId = await getSessionUserId();
      if (!userId) return undefined;
      return getOrderForUser(db(), userId, number);
    },
  };
}

export const myOrders = createProtectedOrders({
  db: getDb,
  getSessionUserId: async () => sessionUserIdFromHeaders(auth, await headers()),
});
