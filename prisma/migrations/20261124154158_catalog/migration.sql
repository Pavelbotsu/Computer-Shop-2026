-- CreateTable
CREATE TABLE "Category" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(16) NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" INTEGER NOT NULL,
    "code" VARCHAR(10) NOT NULL,
    "name" TEXT NOT NULL,
    "nameSortKey" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL,
    "image" TEXT NOT NULL,
    "categoryId" INTEGER NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Category_code_key" ON "Category"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Product_code_key" ON "Product"("code");

-- CreateIndex
CREATE INDEX "Product_categoryId_idx" ON "Product"("categoryId");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- ---------------------------------------------------------------------------
-- Hand-written SQL (Lab 08). Prisma 7 cannot declare CHECK constraints or column
-- collations, so they are part of the migration history and are recreated by
-- `migrate deploy` on an empty database. Do not edit after the migration is applied.
-- ---------------------------------------------------------------------------

-- Sort key compared byte by byte: collation "C" orders UTF-8 strings by their bytes,
-- the same as Buffer.compare in lib/products/query.ts, independent of the server locale.
ALTER TABLE "Product"
  ALTER COLUMN "nameSortKey" TYPE TEXT COLLATE "C";

-- The four stable category codes used by the URL contract (?type=cpu|gpu|ram|disk).
ALTER TABLE "Category"
  ADD CONSTRAINT "category_code_known"
  CHECK ("code" IN ('cpu', 'gpu', 'ram', 'disk'));

ALTER TABLE "Category"
  ADD CONSTRAINT "category_name_not_blank"
  CHECK (length(btrim("name")) > 0);

-- INTEGER already caps the values at 2147483647; the lower bounds are checked here.
ALTER TABLE "Product"
  ADD CONSTRAINT "product_id_positive"
  CHECK ("id" > 0);

ALTER TABLE "Product"
  ADD CONSTRAINT "product_price_nonnegative"
  CHECK ("price" >= 0);

ALTER TABLE "Product"
  ADD CONSTRAINT "product_amount_nonnegative"
  CHECK ("amount" >= 0);

ALTER TABLE "Product"
  ADD CONSTRAINT "product_code_format"
  CHECK ("code" ~ '^[A-Z0-9]{10}$');

-- btrim removes ASCII spaces only; the application validator additionally rejects
-- names that consist of other Unicode whitespace.
ALTER TABLE "Product"
  ADD CONSTRAINT "product_name_not_blank"
  CHECK (length(btrim("name")) > 0);
