import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import prisma from "../config/prisma.js";
class PaymentError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.statusCode = statusCode;
    }
}
const getRazorpayInstance = () => {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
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
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, } = req.body;
        if (typeof razorpay_order_id !== "string" ||
            typeof razorpay_payment_id !== "string" ||
            typeof razorpay_signature !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid payment verification details.",
            });
        }
        const { keySecret, instance } = getRazorpayInstance();
        const payment = await prisma.payment.findFirst({
            where: {
                gatewayOrderId: razorpay_order_id,
                order: {
                    userId,
                },
            },
            include: {
                order: {
                    include: {
                        items: true,
                    },
                },
            },
        });
        if (!payment) {
            return res.status(404).json({
                success: false,
                message: "Payment record not found.",
            });
        }
        // Make repeated successful verification requests safe.
        if (payment.status === "PAID") {
            return res.status(200).json({
                success: true,
                message: "Payment has already been verified.",
                order: payment.order,
            });
        }
        if (payment.status !== "PENDING" ||
            payment.order.status === "CANCELLED") {
            throw new PaymentError("This payment cannot be verified.", 400);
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
        // Confirm the payment is captured and matches our order amount.
        const gatewayPayment = await instance.payments.fetch(razorpay_payment_id);
        if (gatewayPayment.order_id !== razorpay_order_id ||
            gatewayPayment.status !== "captured" ||
            gatewayPayment.currency !== "INR" ||
            gatewayPayment.amount !== Math.round(Number(payment.amount) * 100)) {
            throw new PaymentError("Payment has not been captured or the payment details do not match.", 400);
        }
        const updatedOrder = await prisma.$transaction(async (tx) => {
            // Recheck payment status inside the transaction.
            const currentPayment = await tx.payment.findUnique({
                where: {
                    id: payment.id,
                },
            });
            if (!currentPayment) {
                throw new PaymentError("Payment record not found.", 404);
            }
            if (currentPayment.status === "PAID") {
                return payment.order;
            }
            if (currentPayment.status !== "PENDING") {
                throw new PaymentError("Payment is no longer pending.", 400);
            }
            // Calculate the stock required by each product.
            const requiredStock = new Map();
            for (const item of payment.order.items) {
                if (!item.productId) {
                    throw new PaymentError(`Product information is missing for ${item.productName}.`, 400);
                }
                const quantity = item.area !== null
                    ? Number(item.area)
                    : Number(item.quantity);
                if (!Number.isFinite(quantity) || quantity <= 0) {
                    throw new PaymentError(`Invalid stock quantity for ${item.productName}.`, 400);
                }
                requiredStock.set(item.productId, (requiredStock.get(item.productId) ?? 0) + quantity);
            }
            // Deduct stock only after successful payment verification.
            for (const [productId, quantity] of requiredStock.entries()) {
                const inventoryUpdate = await tx.inventory.updateMany({
                    where: {
                        productId,
                        quantity: {
                            gte: quantity,
                        },
                    },
                    data: {
                        quantity: {
                            decrement: quantity,
                        },
                    },
                });
                if (inventoryUpdate.count !== 1) {
                    throw new PaymentError("Insufficient stock to complete this order. Please contact support.", 409);
                }
                await tx.stockMovement.create({
                    data: {
                        productId,
                        type: "SALE",
                        quantity,
                        reference: payment.order.orderNumber,
                        notes: `Stock deducted after successful payment for order ${payment.order.orderNumber}.`,
                    },
                });
            }
            // Mark payment as paid.
            await tx.payment.update({
                where: {
                    id: payment.id,
                },
                data: {
                    status: "PAID",
                    gatewayPaymentId: razorpay_payment_id,
                    transactionId: razorpay_payment_id,
                },
            });
            // Clear the customer's cart after successful payment.
            const cart = await tx.cart.findUnique({
                where: {
                    userId,
                },
                select: {
                    id: true,
                },
            });
            if (cart) {
                await tx.cartItem.deleteMany({
                    where: {
                        cartId: cart.id,
                    },
                });
            }
            return payment.order;
        });
        return res.status(200).json({
            success: true,
            message: "Payment verified successfully.",
            order: updatedOrder,
        });
    }
    catch (error) {
        if (error instanceof PaymentError) {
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
