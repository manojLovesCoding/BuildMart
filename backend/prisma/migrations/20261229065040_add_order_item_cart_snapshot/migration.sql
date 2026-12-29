-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "cartItemId" TEXT,
ADD COLUMN     "cartItemUpdatedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "OrderItem_cartItemId_idx" ON "OrderItem"("cartItemId");

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_cartItemId_fkey" FOREIGN KEY ("cartItemId") REFERENCES "CartItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
