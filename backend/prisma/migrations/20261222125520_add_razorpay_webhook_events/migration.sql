-- CreateEnum
CREATE TYPE "RazorpayWebhookStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'FAILED');

-- CreateTable
CREATE TABLE "RazorpayWebhookEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "status" "RazorpayWebhookStatus" NOT NULL DEFAULT 'RECEIVED',
    "gatewayOrderId" TEXT,
    "gatewayPaymentId" TEXT,
    "gatewayRefundId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RazorpayWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RazorpayWebhookEvent_eventId_key" ON "RazorpayWebhookEvent"("eventId");

-- CreateIndex
CREATE INDEX "RazorpayWebhookEvent_status_receivedAt_idx" ON "RazorpayWebhookEvent"("status", "receivedAt");

-- CreateIndex
CREATE INDEX "RazorpayWebhookEvent_gatewayOrderId_idx" ON "RazorpayWebhookEvent"("gatewayOrderId");

-- CreateIndex
CREATE INDEX "RazorpayWebhookEvent_gatewayPaymentId_idx" ON "RazorpayWebhookEvent"("gatewayPaymentId");

-- CreateIndex
CREATE INDEX "RazorpayWebhookEvent_gatewayRefundId_idx" ON "RazorpayWebhookEvent"("gatewayRefundId");
