import "server-only";

// Cart data module (Lab 09). Every function receives the owner's `userId` from the protected layer
// (lib/cart/protected-cart.ts), which takes it from the verified session - never from the browser.
// Ownership is part of each SQL statement (WHERE ... AND cart.userId = $user), not a separate
// check followed by an unconditional write.
import { Prisma, type PrismaClient } from "@/lib/generated/prisma/client";
import { PRODUCT_TYPES, type ProductType } from "@/lib/products/types";
import { MAX_CART_QUANTITY, parseCartItemIdInput, parseProductIdInput, parseQuantityInput } from "./cart-input";
import { EMPTY_CART, failure, type CartLineView, type CartResult, type CartView } from "./cart-types";

type Db = PrismaClient;

const NOT_FOUND_MESSAGE = "Nie znaleziono tej pozycji w Twoim koszyku.";

function toProductType(code: string): ProductType {
  if (!(PRODUCT_TYPES as readonly string[]).includes(code)) throw new Error(`Unknown category code "${code}"`);
  return code as ProductType;
}

/** getMyCart: no cart row means an empty cart with total 0 (the row is created on the first write). */
export async function getCartForUser(db: Db, userId: string): Promise<CartView> {
  const cart = await db.cart.findUnique({
    where: { userId },
    select: {
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          quantity: true,
          product: {
            select: { id: true, code: true, name: true, price: true, amount: true, image: true, category: { select: { code: true } } },
          },
        },
      },
    },
  });
  if (!cart || cart.items.length === 0) return EMPTY_CART;

  const items: CartLineView[] = cart.items.map(({ id, quantity, product }) => ({
    itemId: id,
    productId: product.id,
    name: product.name,
    code: product.code,
    type: toProductType(product.category.code),
    image: product.image,
    unitPrice: product.price,
    quantity,
    lineTotal: BigInt(product.price) * BigInt(quantity),
    available: product.amount,
    problem: product.amount === 0 ? "UNAVAILABLE" : quantity > product.amount ? "EXCEEDS_STOCK" : null,
  }));

  return {
    items,
    totalGrosze: items.reduce((sum, item) => sum + item.lineTotal, 0n),
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    hasProblems: items.some((item) => item.problem !== null),
  };
}

/** Id of the user's cart, created on first use. Two concurrent first writes cannot create two carts. */
async function ensureCartId(db: Db, userId: string): Promise<number> {
  try {
    const cart = await db.cart.upsert({ where: { userId }, create: { userId }, update: {}, select: { id: true } });
    return cart.id;
  } catch (error) {
    // The loser of a concurrent create hits UNIQUE("userId"); the winner's row exists now.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return (await db.cart.findUniqueOrThrow({ where: { userId }, select: { id: true } })).id;
    }
    throw error;
  }
}

/**
 * addProduct: +1 unit, atomically. One statement inserts the line or increments it; the database
 * serialises concurrent calls on the (cartId, productId) row and re-evaluates the WHERE clause for
 * the second one, so two parallel adds give +2 only if the limit (99) and the current stock allow it.
 */
export async function addProductForUser(db: Db, userId: string, rawProductId: unknown): Promise<CartResult<{ itemId: number; quantity: number }>> {
  const productId = parseProductIdInput(rawProductId);
  if (productId === null) return failure("INVALID_INPUT", "Nieprawidłowy identyfikator produktu.", { field: "productId" });

  const product = await db.product.findUnique({ where: { id: productId }, select: { amount: true } });
  if (!product) return failure("PRODUCT_NOT_FOUND", "Taki produkt nie istnieje.", { field: "productId" });
  if (product.amount < 1) return failure("UNAVAILABLE", "Produkt jest niedostępny.", { field: "productId", available: 0 });

  const cartId = await ensureCartId(db, userId);
  const rows = await db.$queryRaw<{ id: number; quantity: number }[]>`
    INSERT INTO "CartItem" ("cartId", "productId", "quantity")
    SELECT ${cartId}, p."id", 1 FROM "Product" p WHERE p."id" = ${productId} AND p."amount" >= 1
    ON CONFLICT ("cartId", "productId") DO UPDATE
      SET "quantity" = "CartItem"."quantity" + 1
      WHERE "CartItem"."quantity" < ${MAX_CART_QUANTITY}
        AND "CartItem"."quantity" + 1 <= (SELECT p2."amount" FROM "Product" p2 WHERE p2."id" = "CartItem"."productId")
    RETURNING "id", "quantity"`;

  if (rows.length === 1) {
    return { ok: true, value: { itemId: rows[0].id, quantity: rows[0].quantity }, message: "Dodano do koszyka." };
  }

  // Nothing written - explain why (the reason may have changed meanwhile; the write was refused anyway).
  const [line, current] = await Promise.all([
    db.cartItem.findUnique({ where: { cartId_productId: { cartId, productId } }, select: { quantity: true } }),
    db.product.findUnique({ where: { id: productId }, select: { amount: true } }),
  ]);
  const available = current?.amount ?? 0;
  if (line && line.quantity >= MAX_CART_QUANTITY) {
    return failure("QUANTITY_LIMIT", `Masz już maksymalnie ${MAX_CART_QUANTITY} sztuk tego produktu.`, { field: "productId", available });
  }
  if (available < 1) return failure("UNAVAILABLE", "Produkt jest niedostępny.", { field: "productId", available: 0 });
  return failure("INSUFFICIENT_STOCK", `W magazynie jest tylko ${available} szt.`, { field: "productId", available });
}

/**
 * setQuantity: the new quantity is written only if the item belongs to the user's cart AND the stock
 * covers it - one UPDATE. Someone else's item and a missing item give the same NOT_FOUND.
 */
export async function setQuantityForUser(db: Db, userId: string, rawItemId: unknown, rawQuantity: unknown): Promise<CartResult<{ itemId: number; quantity: number }>> {
  const itemId = parseCartItemIdInput(rawItemId);
  if (itemId === null) return failure("INVALID_INPUT", "Nieprawidłowa pozycja koszyka.", { field: "itemId" });
  const quantity = parseQuantityInput(rawQuantity);
  if (!quantity.ok) return failure("INVALID_INPUT", quantity.message, { field: "quantity" });

  const { count } = await db.cartItem.updateMany({
    where: { id: itemId, cart: { userId }, product: { amount: { gte: quantity.value } } },
    data: { quantity: quantity.value },
  });
  if (count === 1) return { ok: true, value: { itemId, quantity: quantity.value }, message: "Zmieniono ilość." };

  const own = await db.cartItem.findFirst({ where: { id: itemId, cart: { userId } }, select: { product: { select: { amount: true } } } });
  if (!own) return failure("NOT_FOUND", NOT_FOUND_MESSAGE, { field: "itemId" });
  return failure("INSUFFICIENT_STOCK", `W magazynie jest tylko ${own.product.amount} szt.`, {
    field: "quantity",
    available: own.product.amount,
  });
}

/** removeItem: deletes only a line of the user's own cart (owner in the same DELETE). */
export async function removeItemForUser(db: Db, userId: string, rawItemId: unknown): Promise<CartResult<{ itemId: number }>> {
  const itemId = parseCartItemIdInput(rawItemId);
  if (itemId === null) return failure("INVALID_INPUT", "Nieprawidłowa pozycja koszyka.", { field: "itemId" });

  const { count } = await db.cartItem.deleteMany({ where: { id: itemId, cart: { userId } } });
  if (count === 0) return failure("NOT_FOUND", NOT_FOUND_MESSAGE, { field: "itemId" });
  return { ok: true, value: { itemId }, message: "Usunięto pozycję." };
}
