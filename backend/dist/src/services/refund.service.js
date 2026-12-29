import { env } from "../config/env.js";
import prisma from "../config/prisma.js";
/**
 * Requests a full Razorpay refund.
 *
 * The idempotency key is derived from the BuildMart payment ID.
 * Therefore, cancellation and late-payment handling use the same
 * key for the same payment, including when requests are retried.
 */
export const requestRazorpayRefund = async (paymentId, gatewayPaymentId) => {
    const payment = await prisma.payment.findUnique({
        where: {
            id: paymentId,
        },
        include: {
            order: {
                select: {
                    id: true,
                    orderNumber: true,
                    cancellationReason: true,
                },
            },
        },
    });
    if (!payment) {
        throw new Error("Payment record not found.");
    }
    if (payment.method !== "ONLINE") {
        throw new Error("Only online payments can be refunded through Razorpay.");
    }
    if (payment.gatewayPaymentId && payment.gatewayPaymentId !== gatewayPaymentId) {
        throw new Error("Gateway payment ID does not match the recorded payment.");
    }
    if (payment.status === "REFUNDED") {
        return {
            refundId: payment.gatewayRefundId,
            status: "REFUNDED",
        };
    }
    // A previously saved refund is already being processed or completed.
    if (payment.gatewayRefundId) {
        return {
            refundId: payment.gatewayRefundId,
            status: "REFUND_PENDING",
        };
    }
    const keyId = env.RAZORPAY_KEY_ID;
    const keySecret = env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
        throw new Error("Razorpay credentials are not configured.");
    }
    const amount = Math.round(Number(payment.amount) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error("Invalid refund amount.");
    }
    // One stable key per BuildMart payment.
    // All retries for this payment must use the same key and request body.
    const idempotencyKey = `buildmart-refund-${payment.id}`;
    // Record the captured payment and pending refund before calling Razorpay.
    await prisma.payment.updateMany({
        where: {
            id: payment.id,
            status: {
                not: "REFUNDED",
            },
        },
        data: {
            status: "REFUND_PENDING",
            gatewayPaymentId,
            transactionId: gatewayPaymentId,
        },
    });
    // Recheck in case another request completed the refund meanwhile.
    const latestPayment = await prisma.payment.findUnique({
        where: {
            id: payment.id,
        },
    });
    if (!latestPayment) {
        throw new Error("Payment record could not be reloaded.");
    }
    if (latestPayment.status === "REFUNDED") {
        return {
            refundId: latestPayment.gatewayRefundId,
            status: "REFUNDED",
        };
    }
    if (latestPayment.gatewayRefundId) {
        return {
            refundId: latestPayment.gatewayRefundId,
            status: "REFUND_PENDING",
        };
    }
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(gatewayPaymentId)}/refund`, {
        method: "POST",
        headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/json",
            "X-Refund-Idempotency": idempotencyKey,
        },
        body: JSON.stringify({
            amount,
            notes: {
                orderId: payment.order.id,
                orderNumber: payment.order.orderNumber,
                reason: payment.order.cancellationReason || "BuildMart order refund",
            },
        }),
        signal: AbortSignal.timeout(15000),
    });
    const result = (await response.json().catch(() => null));
    if (!response.ok || !result?.id) {
        const description = result?.error?.description || "Razorpay refund request failed.";
        throw new Error(description);
    }
    if (result.payment_id &&
        result.payment_id !== gatewayPaymentId) {
        throw new Error("Razorpay returned a refund for a different payment.");
    }
    const refundStatus = result.status === "processed" ? "REFUNDED" : "REFUND_PENDING";
    await prisma.payment.update({
        where: {
            id: payment.id,
        },
        data: {
            gatewayPaymentId,
            transactionId: gatewayPaymentId,
            gatewayRefundId: result.id,
            status: refundStatus,
        },
    });
    return {
        refundId: result.id,
        status: refundStatus,
    };
};
