-- DropIndex
DROP INDEX "Order_status_idx";

-- DropIndex
DROP INDEX "Payment_orderId_idx";

-- DropIndex
DROP INDEX "ProductImage_productId_idx";

-- DropIndex
DROP INDEX "Purchase_supplierId_idx";

-- DropIndex
DROP INDEX "User_role_idx";

-- CreateIndex
CREATE INDEX "Order_createdAt_id_idx" ON "Order"("createdAt", "id");

-- CreateIndex
CREATE INDEX "Order_status_createdAt_id_idx" ON "Order"("status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Payment_orderId_createdAt_id_idx" ON "Payment"("orderId", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Payment_status_createdAt_idx" ON "Payment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_gatewayPaymentId_idx" ON "Payment"("gatewayPaymentId");

-- CreateIndex
CREATE INDEX "Payment_gatewayOrderId_idx" ON "Payment"("gatewayOrderId");

-- CreateIndex
CREATE INDEX "Product_isActive_createdAt_id_idx" ON "Product"("isActive", "createdAt" DESC, "id" ASC);

-- CreateIndex
CREATE INDEX "Product_isActive_price_id_idx" ON "Product"("isActive", "price", "id");

-- CreateIndex
CREATE INDEX "Product_isActive_name_id_idx" ON "Product"("isActive", "name", "id");

-- CreateIndex
CREATE INDEX "ProductImage_productId_isPrimary_createdAt_idx" ON "ProductImage"("productId", "isPrimary" DESC, "createdAt" ASC);

-- CreateIndex
CREATE INDEX "Purchase_status_createdAt_id_idx" ON "Purchase"("status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Purchase_supplierId_createdAt_idx" ON "Purchase"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_reference_type_productId_idx" ON "StockMovement"("reference", "type", "productId");

-- CreateIndex
CREATE INDEX "User_role_isActive_idx" ON "User"("role", "isActive");
