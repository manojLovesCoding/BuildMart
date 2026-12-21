import Razorpay from "razorpay";
import prisma from "../config/prisma.js";
class OrderError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "OrderError";
        this.statusCode = statusCode;
    }
}
const CANCELLABLE_STATUSES = [
    "PLACED",
    "CONFIRMED",
    "PROCESSING",
    "PACKED",
];
const getOrderId = (req) => {
    const param = req.params.id;
    return Array.isArray(param) ? (param[0] ?? "") : param;
};
const getRazorpayInstance = () => {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
        throw new Error("Razorpay credentials are not configured");
    }
    return new Razorpay({
        key_id: keyId,
        key_secret: keySecret,
    });
};
/**
 * GET /api/orders
 * Get all orders belonging to the logged-in customer.
 */
export const getMyOrders = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Authentication required",
            });
            return;
        }
        const orders = await prisma.order.findMany({
            where: {
                userId,
            },
            orderBy: {
                createdAt: "desc",
            },
            select: {
                id: true,
                orderNumber: true,
                fulfillmentType: true,
                status: true,
                subtotal: true,
                taxAmount: true,
                deliveryCharge: true,
                totalAmount: true,
                cancelledAt: true,
                cancellationReason: true,
                createdAt: true,
                payments: {
                    orderBy: {
                        createdAt: "desc",
                    },
                    select: {
                        id: true,
                        method: true,
                        status: true,
                        amount: true,
                        createdAt: true,
                    },
                },
                _count: {
                    select: {
                        items: true,
                    },
                },
            },
        });
        res.status(200).json({
            success: true,
            orders,
        });
    }
    catch (error) {
        console.error("Get my orders error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch orders",
        });
    }
};
/**
 * GET /api/orders/:id
 * Get a single order belonging to the logged-in customer.
 */
export const getMyOrderById = async (req, res) => {
    try {
        const userId = req.user?.id;
        const orderId = getOrderId(req);
        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Authentication required",
            });
            return;
        }
        if (!orderId) {
            res.status(400).json({
                success: false,
                message: "Order ID is required",
            });
            return;
        }
        const order = await prisma.order.findFirst({
            where: {
                id: orderId,
                userId,
            },
            include: {
                items: true,
                payments: {
                    orderBy: {
                        createdAt: "desc",
                    },
                },
                address: true,
            },
        });
        if (!order) {
            res.status(404).json({
                success: false,
                message: "Order not found",
            });
            return;
        }
        res.status(200).json({
            success: true,
            order,
        });
    }
    catch (error) {
        console.error("Get order details error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch order details",
        });
    }
};
/**
 * POST /api/orders/:id/cancel
 * Cancel an eligible customer order and restore deducted stock.
 */
export const cancelMyOrder = async (req, res) => {
    try {
        const userId = req.user?.id;
        const orderId = getOrderId(req);
        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Authentication required",
            });
            return;
        }
        if (!orderId) {
            res.status(400).json({
                success: false,
                message: "Order ID is required",
            });
            return;
        }
        const reason = typeof req.body.reason === "string" ? req.body.reason.trim() : "";
        if (reason.length < 5 || reason.length > 500) {
            res.status(400).json({
                success: false,
                message: "Cancellation reason must be between 5 and 500 characters",
            });
            return;
        }
        /*
         * Step 1: Cancel the order and restore deducted stock
         * inside one database transaction.
         */
        const cancellation = await prisma.$transaction(async (tx) => {
            const order = await tx.order.findFirst({
                where: {
                    id: orderId,
                    userId,
                },
                include: {
                    payments: {
                        orderBy: {
                            createdAt: "desc",
                        },
                    },
                },
            });
            if (!order) {
                throw new OrderError("Order not found", 404);
            }
            if (!CANCELLABLE_STATUSES.includes(order.status)) {
                throw new OrderError(`This order cannot be cancelled because its status is ${order.status}`, 409);
            }
            const payment = order.payments[0];
            if (!payment) {
                throw new OrderError("Payment record not found", 400);
            }
            const needsRefund = payment.method === "ONLINE" && payment.status === "PAID";
            if (needsRefund && !payment.gatewayPaymentId) {
                throw new OrderError("Razorpay payment ID is missing. Please contact support.", 400);
            }
            /*
             * Conditional update prevents duplicate cancellation
             * and duplicate stock restoration.
             */
            const updatedOrder = await tx.order.updateMany({
                where: {
                    id: order.id,
                    userId,
                    status: {
                        in: [...CANCELLABLE_STATUSES],
                    },
                },
                data: {
                    status: "CANCELLED",
                    cancelledAt: new Date(),
                    cancellationReason: reason,
                },
            });
            if (updatedOrder.count !== 1) {
                throw new OrderError("This order has already been cancelled or can no longer be cancelled", 409);
            }
            /*
             * Find stock movements associated with this order.
             * Restore only stock that was previously deducted.
             */
            const movements = await tx.stockMovement.findMany({
                where: {
                    reference: order.orderNumber,
                    type: {
                        in: ["SALE", "RETURN"],
                    },
                },
                select: {
                    productId: true,
                    type: true,
                    quantity: true,
                },
            });
            const stockByProduct = new Map();
            for (const movement of movements) {
                const current = stockByProduct.get(movement.productId) ?? {
                    sold: 0,
                    returned: 0,
                };
                const quantity = Number(movement.quantity);
                if (movement.type === "SALE") {
                    current.sold += quantity;
                }
                else if (movement.type === "RETURN") {
                    current.returned += quantity;
                }
                stockByProduct.set(movement.productId, current);
            }
            for (const [productId, quantities] of stockByProduct) {
                const restoreQuantity = quantities.sold - quantities.returned;
                if (restoreQuantity <= 0) {
                    continue;
                }
                await tx.inventory.update({
                    where: {
                        productId,
                    },
                    data: {
                        quantity: {
                            increment: restoreQuantity,
                        },
                    },
                });
                await tx.stockMovement.create({
                    data: {
                        productId,
                        type: "RETURN",
                        quantity: restoreQuantity,
                        reference: order.orderNumber,
                        notes: `Stock restored due to cancellation of order ${order.orderNumber}`,
                    },
                });
            }
            /*
             * Update payment status.
             */
            let newPaymentStatus = payment.status;
            if (needsRefund) {
                newPaymentStatus = "REFUND_PENDING";
            }
            else if (payment.status === "PENDING" ||
                payment.status === "COD_PENDING") {
                newPaymentStatus = "CANCELLED";
            }
            await tx.payment.update({
                where: {
                    id: payment.id,
                },
                data: {
                    status: newPaymentStatus,
                },
            });
            return {
                orderId: order.id,
                orderNumber: order.orderNumber,
                paymentId: payment.id,
                gatewayPaymentId: payment.gatewayPaymentId,
                paymentAmount: Number(payment.amount),
                paymentStatus: newPaymentStatus,
                needsRefund,
            };
        });
        /*
         * Step 2: Request Razorpay refund after the database
         * transaction has successfully completed.
         */
        if (cancellation.needsRefund) {
            let refund;
            try {
                const razorpay = getRazorpayInstance();
                refund = await razorpay.payments.refund(cancellation.gatewayPaymentId, {
                    amount: Math.round(cancellation.paymentAmount * 100),
                    notes: {
                        orderId: cancellation.orderId,
                        orderNumber: cancellation.orderNumber,
                        reason,
                    },
                });
            }
            catch (refundError) {
                console.error("Razorpay refund request error:", refundError);
                res.status(202).json({
                    success: true,
                    message: "Order cancelled successfully. Your refund is pending processing.",
                    orderId: cancellation.orderId,
                    orderNumber: cancellation.orderNumber,
                    paymentStatus: "REFUND_PENDING",
                });
                return;
            }
            /*
             * Mark REFUNDED only when Razorpay reports processed.
             */
            const refundCompleted = refund.status === "processed";
            try {
                await prisma.payment.update({
                    where: {
                        id: cancellation.paymentId,
                    },
                    data: {
                        status: refundCompleted ? "REFUNDED" : "REFUND_PENDING",
                        gatewayRefundId: refund.id,
                    },
                });
            }
            catch (databaseError) {
                console.error("Unable to save Razorpay refund details:", databaseError);
                res.status(202).json({
                    success: true,
                    message: "Order cancelled successfully. Refund processing is being reconciled.",
                    orderId: cancellation.orderId,
                    orderNumber: cancellation.orderNumber,
                    paymentStatus: "REFUND_PENDING",
                    refundId: refund.id,
                });
                return;
            }
            res.status(200).json({
                success: true,
                message: refundCompleted
                    ? "Order cancelled successfully. Your refund has been processed."
                    : "Order cancelled successfully. Your refund is being processed.",
                orderId: cancellation.orderId,
                orderNumber: cancellation.orderNumber,
                paymentStatus: refundCompleted ? "REFUNDED" : "REFUND_PENDING",
                refundId: refund.id,
            });
            return;
        }
        /*
         * COD and pending online payment cancellation response.
         */
        res.status(200).json({
            success: true,
            message: "Order cancelled successfully",
            orderId: cancellation.orderId,
            orderNumber: cancellation.orderNumber,
            paymentStatus: cancellation.paymentStatus,
        });
    }
    catch (error) {
        console.error("Cancel order error:", error);
        if (error instanceof OrderError) {
            res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
            return;
        }
        res.status(500).json({
            success: false,
            message: "Unable to cancel order",
        });
    }
};
