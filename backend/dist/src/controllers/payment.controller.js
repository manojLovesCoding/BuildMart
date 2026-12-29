import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import prisma from "../config/prisma.js";
import { PaymentProcessingError, processCapturedPayment, } from "../services/payment.service.js";
import { requestRazorpayRefund } from "../services/refund.service.js";
import { env } from "../config/env.js";
class PaymentError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "PaymentError";
        this.statusCode = statusCode;
    }
}
const getRazorpayInstance = () => {
    const keyId = env.RAZORPAY_KEY_ID;
    const keySecret = env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
        throw new Error("Razorpay credentials are not configured.");
    }
    return {
        keySecret,
        instance: new Razorpay({
            key_id: keyId,
            key_secret: keySecret,
        }),
    };
};
export const verifyRazorpayPayment = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
        if (typeof razorpay_order_id !== "string" ||
            typeof razorpay_payment_id !== "string" ||
            typeof razorpay_signature !== "string" ||
            !razorpay_order_id.trim() ||
            !razorpay_payment_id.trim()) {
            return res.status(400).json({
                success: false,
                message: "Invalid payment verification details.",
            });
        }
        // Razorpay HMAC SHA-256 signatures must contain exactly 64 hex characters.
        if (!/^[a-fA-F0-9]{64}$/.test(razorpay_signature)) {
            throw new PaymentError("Payment signature verification failed.", 400);
        }
        const { keySecret, instance } = getRazorpayInstance();
        // Find the payment using both the gateway order ID and customer ownership.
        const payment = await prisma.payment.findFirst({
            where: {
                gatewayOrderId: razorpay_order_id,
                method: "ONLINE",
                order: {
                    userId,
                },
            },
            include: {
                order: true,
            },
        });
        if (!payment) {
            return res.status(404).json({
                success: false,
                message: "Payment record not found.",
            });
        }
        // Verify the signature using the server-side secret.
        const generatedSignature = createHmac("sha256", keySecret)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest("hex");
        const generatedBuffer = Buffer.from(generatedSignature, "hex");
        const receivedBuffer = Buffer.from(razorpay_signature, "hex");
        if (generatedBuffer.length !== receivedBuffer.length ||
            !timingSafeEqual(generatedBuffer, receivedBuffer)) {
            throw new PaymentError("Payment signature verification failed.", 400);
        }
        // Confirm the payment directly with Razorpay.
        const gatewayPayment = await instance.payments.fetch(razorpay_payment_id);
        if (gatewayPayment.order_id !== razorpay_order_id ||
            gatewayPayment.status !== "captured" ||
            gatewayPayment.currency !== "INR" ||
            gatewayPayment.amount !== Math.round(Number(payment.amount) * 100)) {
            throw new PaymentError("Payment has not been captured or the payment details do not match.", 400);
        }
        // Shared processing prevents duplicate stock deductions.
        const result = await processCapturedPayment(payment.id, razorpay_payment_id);
        if (result.status === "REFUNDED") {
            return res.status(200).json({
                success: true,
                message: "This payment has already been refunded.",
                order: result.order,
            });
        }
        /*
         * A captured payment for a cancelled order must be refunded.
         * Use the shared refund service so cancellation and late-payment
         * handling use the same idempotency key.
         */
        if (result.status === "REFUND_REQUIRED") {
            try {
                const refund = await requestRazorpayRefund(payment.id, razorpay_payment_id);
                return res.status(refund.status === "REFUNDED" ? 200 : 202).json({
                    success: true,
                    message: refund.status === "REFUNDED"
                        ? "The order was cancelled and the payment has been refunded."
                        : "The order was cancelled. Your refund is being processed.",
                    order: result.order,
                    paymentStatus: refund.status,
                    refundId: refund.refundId,
                });
            }
            catch (refundError) {
                console.error("Razorpay late-payment refund error:", refundError);
                // The payment remains REFUND_PENDING for reconciliation.
                return res.status(202).json({
                    success: true,
                    message: "The order is cancelled, but your refund is still pending processing.",
                    order: result.order,
                    paymentStatus: "REFUND_PENDING",
                });
            }
        }
        return res.status(200).json({
            success: true,
            message: "Payment verified successfully.",
            order: result.order,
        });
    }
    catch (error) {
        if (error instanceof PaymentError ||
            error instanceof PaymentProcessingError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Razorpay payment verification error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to verify payment. Please try again.",
        });
    }
};
