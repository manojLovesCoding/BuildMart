import { env } from "../config/env.js";
import prisma from "../config/prisma.js";
/**
 * Requests a full Razorpay refund.
 *
 * The idempotency key is derived from the BuildMart payment ID.
 * Cancellation and late-payment handling therefore use the same
 * key and request body when retrying the same refund.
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
    if (payment.gatewayPaymentId &&
        payment.gatewayPaymentId !== gatewayPaymentId) {
        throw new Error("Gateway payment ID does not match the recorded payment.");
    }
    if (payment.status === "REFUNDED") {
        return {
            refundId: payment.gatewayRefundId,
            status: "REFUNDED",
        };
    }
    if (payment.status !== "PAID" && payment.status !== "REFUND_PENDING") {
        throw new Error("Only captured payments can be refunded.");
    }
    // A previously saved refund is already being processed.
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
    // Never generate a different key for a retry of this refund.
    const idempotencyKey = `buildmart-refund-${payment.id}`;
    if (!/^[A-Za-z0-9_-]{10,}$/.test(idempotencyKey)) {
        throw new Error("Invalid Razorpay refund idempotency key.");
    }
    // Record the pending refund before contacting Razorpay.
    await prisma.payment.updateMany({
        where: {
            id: payment.id,
            status: {
                in: ["PAID", "REFUND_PENDING"],
            },
            OR: [{ gatewayPaymentId: null }, { gatewayPaymentId }],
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
    if (latestPayment.gatewayPaymentId !== gatewayPaymentId) {
        throw new Error("Gateway payment ID does not match the recorded payment.");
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
    if (latestPayment.status !== "REFUND_PENDING") {
        throw new Error("Payment is not eligible for refund processing.");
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
    const result = (await response
        .json()
        .catch(() => null));
    if (!response.ok || !result?.id) {
        throw new Error(result?.error?.description || "Razorpay refund request failed.");
    }
    // Validate the returned refund against the requested operation.
    if (result.payment_id !== gatewayPaymentId ||
        result.amount !== amount ||
        result.currency !== "INR") {
        throw new Error("Razorpay returned refund details that do not match the requested refund.");
    }
    if (result.status !== "processed" &&
        result.status !== "pending" &&
        result.status !== "failed") {
        throw new Error("Razorpay returned an unknown refund status.");
    }
    if (result.status === "failed") {
        throw new Error("Razorpay reported that the refund failed. Reconciliation is required.");
    }
    const refundStatus = result.status === "processed" ? "REFUNDED" : "REFUND_PENDING";
    /*
     * Never allow a concurrent pending response to downgrade
     * a refund that another request has already marked REFUNDED.
     */
    await prisma.payment.updateMany({
        where: {
            id: payment.id,
            status: {
                not: "REFUNDED",
            },
        },
        data: {
            gatewayPaymentId,
            transactionId: gatewayPaymentId,
            gatewayRefundId: result.id,
            status: refundStatus,
        },
    });
    // Return the final database state, not just this request's response.
    const finalPayment = await prisma.payment.findUnique({
        where: {
            id: payment.id,
        },
        select: {
            status: true,
            gatewayRefundId: true,
        },
    });
    if (!finalPayment) {
        throw new Error("Payment record could not be reloaded.");
    }
    if (finalPayment.status !== "REFUNDED" &&
        finalPayment.status !== "REFUND_PENDING") {
        throw new Error("Unexpected payment status after refund processing.");
    }
    return {
        refundId: finalPayment.gatewayRefundId,
        status: finalPayment.status === "REFUNDED" ? "REFUNDED" : "REFUND_PENDING",
    };
};
