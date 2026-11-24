// Order snapshot (Lab 08, order history extension). An order copies what was bought - code, name
// and unit price in grosze - at the moment of purchase, so later price changes or a deleted
// product never change its value. Money is computed in bigint: int4 price x quantity can exceed int4.
import type { OrderStatus, PrismaClient } from "@/lib/generated/prisma/client";

export interface OrderLineRequest {
  productId: number;
  quantity: number;
}

export interface SnapshotSource {
  id: number;
  code: string;
  name: string;
  /** Current unit price in grosze. */
  price: number;
}

export interface OrderLineSnapshot {
  productId: number;
  productCode: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: bigint;
}

export class OrderSnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderSnapshotError";
  }
}

/** Pure: builds the order lines and the exact total from the current products. */
export function buildOrderSnapshot(
  products: readonly SnapshotSource[],
  lines: readonly OrderLineRequest[],
): { items: OrderLineSnapshot[]; totalGrosze: bigint } {
  if (lines.length === 0) throw new OrderSnapshotError("An order needs at least one line.");
  const byId = new Map(products.map((product) => [product.id, product]));
  const seen = new Set<number>();

  const items = lines.map(({ productId, quantity }) => {
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new OrderSnapshotError(`Quantity must be a positive integer, got ${quantity}.`);
    }
    if (seen.has(productId)) throw new OrderSnapshotError(`Product ${productId} appears twice in one order.`);
    seen.add(productId);
    const product = byId.get(productId);
    if (!product) throw new OrderSnapshotError(`Product ${productId} does not exist.`);
    return {
      productId,
      productCode: product.code,
      productName: product.name,
      unitPrice: product.price,
      quantity,
      lineTotal: BigInt(product.price) * BigInt(quantity),
    };
  });

  const totalGrosze = items.reduce((sum, item) => sum + item.lineTotal, 0n);
  return { items, totalGrosze };
}

export interface NewOrder {
  number: string;
  userId: string;
  status: OrderStatus;
  placedAt: Date;
  lines: readonly OrderLineRequest[];
}

/**
 * Reads the current products and writes the order with its snapshot lines in ONE transaction:
 * either the whole order exists or nothing does.
 */
export async function createOrderWithSnapshot(prisma: PrismaClient, order: NewOrder) {
  return prisma.$transaction(async (tx) => {
    const products = await tx.product.findMany({
      where: { id: { in: order.lines.map((line) => line.productId) } },
      select: { id: true, code: true, name: true, price: true },
    });
    const { items, totalGrosze } = buildOrderSnapshot(products, order.lines);
    return tx.order.create({
      data: {
        number: order.number,
        userId: order.userId,
        status: order.status,
        placedAt: order.placedAt,
        totalGrosze,
        items: { create: items },
      },
      include: { items: true },
    });
  });
}
