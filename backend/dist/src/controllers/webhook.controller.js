import { createHmac, timingSafeEqual } from "node:crypto";
import prisma from "../config/prisma.js";
import { processCapturedPayment } from "../services/payment.service.js";
import { requestRazorpayRefund } from "../services/refund.service.js";
import { env } from "../config/env.js";
const PROCESSING_TIMEOUT_MS = 5 * 60 * 1000;
const verifyWebhookSignature = (rawBody, signature, secret) => {
    if (!/^[a-f0-9]{64}$/i.test(signature)) {
        return false;
    }
    const expectedSignature = createHmac("sha256", secret)
        .update(rawBody)
        .digest("hex");
    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const receivedBuffer = Buffer.from(signature, "hex");
    return (expectedBuffer.length === receivedBuffer.length &&
        timingSafeEqual(expectedBuffer, receivedBuffer));
};
const getHeaderValue = (value) => {
    return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
};
const claimWebhookEvent = async (eventId, eventType, gatewayOrderId, gatewayPaymentId, gatewayRefundId) => {
    let existingEvent = await prisma.razorpayWebhookEvent.findUnique({
        where: { eventId },
    });
    if (!existingEvent) {
        try {
            await prisma.razorpayWebhookEvent.create({
                data: {
                    eventId,
                    eventType,
                    gatewayOrderId,
                    gatewayPaymentId,
                    gatewayRefundId,
                    status: "RECEIVED",
                    attempts: 0,
                },
            });
        }
        catch (error) {
            // Another request may have created the same event first.
            existingEvent = await prisma.razorpayWebhookEvent.findUnique({
                where: { eventId },
            });
            if (!existingEvent) {
                throw error;
            }
        }
    }
    const staleBefore = new Date(Date.now() - PROCESSING_TIMEOUT_MS);
    // Only one request can change an eligible event to PROCESSING.
    const claim = await prisma.razorpayWebhookEvent.updateMany({
        where: {
            eventId,
            OR: [
                { status: "RECEIVED" },
                { status: "FAILED" },
                {
                    status: "PROCESSING",
                    updatedAt: { lt: staleBefore },
                },
            ],
        },
        data: {
            status: "PROCESSING",
            attempts: { increment: 1 },
            lastError: null,
            eventType,
            gatewayOrderId,
            gatewayPaymentId,
            gatewayRefundId,
        },
    });
    if (claim.count === 1) {
        return true;
    }
    const latestEvent = await prisma.razorpayWebhookEvent.findUnique({
        where: { eventId },
        select: { status: true },
    });
    if (!latestEvent) {
        throw new Error("Webhook event could not be loaded after claiming.");
    }
    // A processed event or an event currently owned by another request
    // must not be processed again.
    return false;
};
const markEventProcessed = async (eventId) => {
    const result = await prisma.razorpayWebhookEvent.updateMany({
        where: {
            eventId,
            status: "PROCESSING",
        },
        data: {
            status: "PROCESSED",
            processedAt: new Date(),
            lastError: null,
        },
    });
    if (result.count !== 1) {
        throw new Error("Webhook event processing claim was lost.");
    }
};
/**
 * POST /api/webhooks/razorpay
 *
 * Receives Razorpay payment and refund events.
 * This endpoint must receive the original raw request body.
 */
export const handleRazorpayWebhook = async (req, res) => {
    let eventId = "";
    let claimedEvent = false;
    try {
        const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET;
        if (!webhookSecret) {
            res.status(500).json({
                success: false,
                message: "Webhook secret is not configured.",
            });
            return;
        }
        if (!Buffer.isBuffer(req.body)) {
            res.status(400).json({
                success: false,
                message: "Raw webhook body is required.",
            });
            return;
        }
        const signature = getHeaderValue(req.headers["x-razorpay-signature"]);
        eventId = getHeaderValue(req.headers["x-razorpay-event-id"]);
        if (!signature || !eventId) {
            res.status(400).json({
                success: false,
                message: "Webhook signature or event ID is missing.",
            });
            return;
        }
        if (!verifyWebhookSignature(req.body, signature, webhookSecret)) {
            res.status(400).json({
                success: false,
                message: "Invalid Razorpay webhook signature.",
            });
            return;
        }
        let webhook;
        try {
            webhook = JSON.parse(req.body.toString("utf8"));
        }
        catch {
            res.status(400).json({
                success: false,
                message: "Invalid webhook JSON.",
            });
            return;
        }
        const eventType = webhook.event;
        if (!eventType) {
            res.status(400).json({
                success: false,
                message: "Webhook event type is missing.",
            });
            return;
        }
        const paymentEntity = webhook.payload?.payment?.entity;
        const refundEntity = webhook.payload?.refund?.entity;
        const gatewayOrderId = paymentEntity?.order_id ?? null;
        const gatewayPaymentId = paymentEntity?.id ?? refundEntity?.payment_id ?? null;
        const gatewayRefundId = refundEntity?.id ?? null;
        // Step 1: Atomically claim the event.
        claimedEvent = await claimWebhookEvent(eventId, eventType, gatewayOrderId, gatewayPaymentId, gatewayRefundId);
        if (!claimedEvent) {
            res.status(200).json({
                success: true,
                message: "Webhook event is already processed or being processed.",
            });
            return;
        }
        // Step 2: Handle captured payments.
        if (eventType === "payment.captured") {
            if (!paymentEntity?.id ||
                !paymentEntity.order_id ||
                paymentEntity.status !== "captured") {
                throw new Error("Invalid captured payment payload.");
            }
            const payment = await prisma.payment.findFirst({
                where: {
                    gatewayOrderId: paymentEntity.order_id,
                },
            });
            if (!payment) {
                throw new Error(`BuildMart payment not found for Razorpay order ${paymentEntity.order_id}.`);
            }
            if (paymentEntity.currency !== "INR" ||
                paymentEntity.amount !== Math.round(Number(payment.amount) * 100)) {
                throw new Error("Captured payment amount or currency does not match the BuildMart payment.");
            }
            const result = await processCapturedPayment(payment.id, paymentEntity.id);
            if (result.status === "REFUND_REQUIRED") {
                await requestRazorpayRefund(payment.id, paymentEntity.id);
            }
        }
        else if (eventType === "payment.failed") {
            // Step 3: Handle failed payments.
            if (!paymentEntity?.id || !paymentEntity.order_id) {
                throw new Error("Invalid failed payment payload.");
            }
            await prisma.payment.updateMany({
                where: {
                    gatewayOrderId: paymentEntity.order_id,
                    status: "PENDING",
                },
                data: {
                    status: "FAILED",
                    gatewayPaymentId: paymentEntity.id,
                },
            });
        }
        else if (eventType === "refund.processed") {
            // Step 4: Handle processed refunds.
            if (!refundEntity?.id || !refundEntity.payment_id) {
                throw new Error("Invalid processed refund payload.");
            }
            const payment = await prisma.payment.findFirst({
                where: {
                    OR: [
                        { gatewayRefundId: refundEntity.id },
                        { gatewayPaymentId: refundEntity.payment_id },
                    ],
                },
            });
            if (!payment) {
                throw new Error(`BuildMart payment not found for Razorpay refund ${refundEntity.id}.`);
            }
            await prisma.payment.update({
                where: { id: payment.id },
                data: {
                    status: "REFUNDED",
                    gatewayRefundId: refundEntity.id,
                    gatewayPaymentId: refundEntity.payment_id,
                },
            });
        }
        else if (eventType === "refund.failed") {
            // Step 5: Handle failed refunds.
            if (!refundEntity?.id || !refundEntity.payment_id) {
                throw new Error("Invalid failed refund payload.");
            }
            const payment = await prisma.payment.findFirst({
                where: {
                    OR: [
                        { gatewayRefundId: refundEntity.id },
                        { gatewayPaymentId: refundEntity.payment_id },
                    ],
                },
            });
            if (!payment) {
                throw new Error(`BuildMart payment not found for failed refund ${refundEntity.id}.`);
            }
            // Do not allow an older failed event to undo a successful refund.
            await prisma.payment.updateMany({
                where: {
                    id: payment.id,
                    status: { not: "REFUNDED" },
                },
                data: {
                    status: "REFUND_PENDING",
                    gatewayRefundId: refundEntity.id,
                    gatewayPaymentId: refundEntity.payment_id,
                },
            });
        }
        // Unknown event types are safely acknowledged.
        await markEventProcessed(eventId);
        res.status(200).json({
            success: true,
            message: "Webhook processed successfully.",
            event: eventType,
        });
    }
    catch (error) {
        console.error("Razorpay webhook processing error:", error);
        if (eventId && claimedEvent) {
            try {
                await prisma.razorpayWebhookEvent.updateMany({
                    where: {
                        eventId,
                        status: "PROCESSING",
                    },
                    data: {
                        status: "FAILED",
                        lastError: error instanceof Error
                            ? error.message
                            : "Unknown webhook processing error.",
                    },
                });
            }
            catch (databaseError) {
                console.error("Unable to update webhook event:", databaseError);
            }
        }
        res.status(500).json({
            success: false,
            message: "Webhook processing failed. Razorpay can retry this event.",
        });
    }
};
