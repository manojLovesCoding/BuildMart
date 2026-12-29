import { createHmac, timingSafeEqual } from "node:crypto";
import prisma from "../config/prisma.js";
import { processCapturedPayment } from "../services/payment.service.js";
import { requestRazorpayRefund } from "../services/refund.service.js";
import { env } from "../config/env.js";
const PROCESSING_TIMEOUT_MS = 5 * 60 * 1000;
const verifyWebhookSignature = (rawBody, signature, secret) => {
    if (!/^[a-fA-F0-9]{64}$/.test(signature)) {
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
/**
 * Atomically claims an event.
 *
 * The attempts value identifies the worker's claim.
 * If an event becomes stale and another worker reclaims it,
 * the previous worker can no longer update its status.
 */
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
            // Another request may have created the same event.
            existingEvent = await prisma.razorpayWebhookEvent.findUnique({
                where: { eventId },
            });
            if (!existingEvent) {
                throw error;
            }
        }
    }
    const staleBefore = new Date(Date.now() - PROCESSING_TIMEOUT_MS);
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
    if (claim.count !== 1) {
        return {
            claimed: false,
            attempt: null,
        };
    }
    const claimedEvent = await prisma.razorpayWebhookEvent.findUnique({
        where: { eventId },
        select: {
            attempts: true,
            status: true,
        },
    });
    if (!claimedEvent || claimedEvent.status !== "PROCESSING") {
        throw new Error("Webhook event claim could not be verified.");
    }
    return {
        claimed: true,
        attempt: claimedEvent.attempts,
    };
};
/**
 * Marks an event as processed only if this worker still owns
 * the processing attempt.
 */
const markEventProcessed = async (eventId, attempt) => {
    const result = await prisma.razorpayWebhookEvent.updateMany({
        where: {
            eventId,
            status: "PROCESSING",
            attempts: attempt,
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
 * Marks an event as failed only if this worker still owns
 * the processing attempt.
 */
const markEventFailed = async (eventId, attempt, error) => {
    await prisma.razorpayWebhookEvent.updateMany({
        where: {
            eventId,
            status: "PROCESSING",
            attempts: attempt,
        },
        data: {
            status: "FAILED",
            lastError: error instanceof Error
                ? error.message.slice(0, 2000)
                : "Unknown webhook processing error.",
        },
    });
};
const isValidGatewayAmount = (gatewayAmount, paymentAmount) => {
    return (typeof gatewayAmount === "number" &&
        Number.isSafeInteger(gatewayAmount) &&
        gatewayAmount === Math.round(paymentAmount * 100));
};
const validatePaymentEntity = (entity, expectedStatus) => {
    if (!entity?.id || !entity.order_id || entity.status !== expectedStatus) {
        throw new Error(`Invalid ${expectedStatus} payment webhook payload.`);
    }
};
const validateRefundEntity = (entity, expectedStatus) => {
    if (!entity?.id ||
        !entity.payment_id ||
        entity.status !== expectedStatus ||
        entity.currency !== "INR" ||
        typeof entity.amount !== "number" ||
        !Number.isSafeInteger(entity.amount) ||
        entity.amount <= 0) {
        throw new Error(`Invalid ${expectedStatus} refund webhook payload.`);
    }
};
/**
 * Finds and validates the BuildMart payment associated with
 * a Razorpay refund.
 *
 * BuildMart currently supports full refunds only.
 */
const findRefundPayment = async (refundEntity) => {
    if (!refundEntity.id || !refundEntity.payment_id) {
        throw new Error("Refund identifiers are missing.");
    }
    const payment = await prisma.payment.findFirst({
        where: {
            method: "ONLINE",
            OR: [
                { gatewayRefundId: refundEntity.id },
                { gatewayPaymentId: refundEntity.payment_id },
            ],
        },
    });
    if (!payment) {
        throw new Error(`BuildMart payment not found for Razorpay refund ${refundEntity.id}.`);
    }
    if (payment.gatewayPaymentId &&
        payment.gatewayPaymentId !== refundEntity.payment_id) {
        throw new Error("Refund payment ID does not match BuildMart.");
    }
    if (payment.gatewayRefundId && payment.gatewayRefundId !== refundEntity.id) {
        throw new Error("Refund ID does not match the recorded refund.");
    }
    if (!isValidGatewayAmount(refundEntity.amount, Number(payment.amount))) {
        throw new Error("Refund amount does not match the full BuildMart payment amount.");
    }
    return payment;
};
/**
 * POST /api/webhooks/razorpay
 *
 * Receives Razorpay payment and refund events.
 * This endpoint must receive the original raw request body.
 */
export const handleRazorpayWebhook = async (req, res) => {
    let eventId = "";
    let claimedAttempt = null;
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
        if (!signature || !eventId || eventId.length > 255) {
            res.status(400).json({
                success: false,
                message: "Webhook signature or event ID is missing or invalid.",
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
        if (typeof eventType !== "string" || !eventType.trim()) {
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
        const claim = await claimWebhookEvent(eventId, eventType, gatewayOrderId, gatewayPaymentId, gatewayRefundId);
        if (!claim.claimed || claim.attempt === null) {
            res.status(200).json({
                success: true,
                message: "Webhook event is already processed or being processed.",
            });
            return;
        }
        claimedAttempt = claim.attempt;
        // Step 2: Handle captured payments.
        if (eventType === "payment.captured") {
            validatePaymentEntity(paymentEntity, "captured");
            const payment = await prisma.payment.findFirst({
                where: {
                    gatewayOrderId: paymentEntity.order_id,
                    method: "ONLINE",
                },
            });
            if (!payment) {
                throw new Error(`BuildMart payment not found for Razorpay order ${paymentEntity.order_id}.`);
            }
            if (paymentEntity.currency !== "INR" ||
                !isValidGatewayAmount(paymentEntity.amount, Number(payment.amount))) {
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
                    method: "ONLINE",
                    status: "PENDING",
                },
                data: {
                    status: "FAILED",
                    gatewayPaymentId: paymentEntity.id,
                },
            });
        }
        else if (eventType === "refund.processed") {
            // Step 4: Handle successfully processed full refunds.
            validateRefundEntity(refundEntity, "processed");
            const payment = await findRefundPayment(refundEntity);
            const result = await prisma.payment.updateMany({
                where: {
                    id: payment.id,
                    method: "ONLINE",
                    OR: [
                        { gatewayPaymentId: null },
                        { gatewayPaymentId: refundEntity.payment_id },
                    ],
                    AND: [
                        {
                            OR: [
                                { gatewayRefundId: null },
                                { gatewayRefundId: refundEntity.id },
                            ],
                        },
                    ],
                },
                data: {
                    status: "REFUNDED",
                    gatewayPaymentId: refundEntity.payment_id,
                    transactionId: refundEntity.payment_id,
                    gatewayRefundId: refundEntity.id,
                },
            });
            if (result.count !== 1) {
                const latestPayment = await prisma.payment.findUnique({
                    where: { id: payment.id },
                    select: {
                        status: true,
                        gatewayRefundId: true,
                    },
                });
                if (latestPayment?.status !== "REFUNDED" ||
                    latestPayment.gatewayRefundId !== refundEntity.id) {
                    throw new Error("Unable to safely update the processed refund.");
                }
            }
        }
        else if (eventType === "refund.failed") {
            // Step 5: Handle failed full refunds.
            validateRefundEntity(refundEntity, "failed");
            const payment = await findRefundPayment(refundEntity);
            await prisma.payment.updateMany({
                where: {
                    id: payment.id,
                    method: "ONLINE",
                    status: { not: "REFUNDED" },
                    OR: [
                        { gatewayPaymentId: null },
                        { gatewayPaymentId: refundEntity.payment_id },
                    ],
                    AND: [
                        {
                            OR: [
                                { gatewayRefundId: null },
                                { gatewayRefundId: refundEntity.id },
                            ],
                        },
                    ],
                },
                data: {
                    status: "REFUND_PENDING",
                    gatewayPaymentId: refundEntity.payment_id,
                    transactionId: refundEntity.payment_id,
                    gatewayRefundId: refundEntity.id,
                },
            });
        }
        // Unknown event types are safely acknowledged.
        await markEventProcessed(eventId, claimedAttempt);
        res.status(200).json({
            success: true,
            message: "Webhook processed successfully.",
            event: eventType,
        });
    }
    catch (error) {
        console.error("Razorpay webhook processing error:", error);
        if (eventId && claimedAttempt !== null) {
            try {
                await markEventFailed(eventId, claimedAttempt, error);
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
