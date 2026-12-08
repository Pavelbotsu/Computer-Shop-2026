-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "requestKey" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "Order_userId_requestKey_key" ON "Order"("userId", "requestKey");


-- ---------------------------------------------------------------------------
-- Hand-written SQL (Lab 09, checkout extension).
-- Order numbers come from a sequence: unique under concurrency without a "max + 1" race.
-- It starts at 1000, above the demo fixture numbers ZAM-2026-000001..000004; the year part
-- is added by the application (ZAM-YYYY-NNNNNN, CHECK "order_number_format").
-- ---------------------------------------------------------------------------
CREATE SEQUENCE "order_number_seq" AS INTEGER START WITH 1000 MAXVALUE 999999 NO CYCLE;
