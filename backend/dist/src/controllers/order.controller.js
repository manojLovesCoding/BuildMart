import prisma from "../config/prisma.js";
import { requestRazorpayRefund } from "../services/refund.service.js";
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
const ACTIVE_ORDER_STATUSES = [
    "PLACED",
    "CONFIRMED",
    "PROCESSING",
    "PACKED",
    "SHIPPED",
    "READY_FOR_PICKUP",
];
const COMPLETED_ORDER_STATUSES = ["DELIVERED", "COLLECTED"];
const CANCELLED_ORDER_STATUSES = ["CANCELLED"];
const DEFAULT_ORDER_PAGE = 1;
const DEFAULT_ORDER_LIMIT = 20;
const MAX_ORDER_LIMIT = 50;
const MAX_ORDER_PAGE = 100000;
const parsePositiveInteger = (value, defaultValue, maximum) => {
    if (value === undefined) {
        return defaultValue;
    }
    if (typeof value !== "string" || !/^\d+$/.test(value)) {
        return null;
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
        return null;
    }
    return parsed;
};
const getOrderId = (req) => {
    const param = req.params.id;
    return Array.isArray(param) ? (param[0] ?? "") : param;
};
/**
 * GET /api/orders
 * Get paginated orders belonging to the logged-in customer.
 */
export const getMyOrders = async (req, res, next) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
            return;
        }
        const page = parsePositiveInteger(req.query.page, DEFAULT_ORDER_PAGE, MAX_ORDER_PAGE);
        const limit = parsePositiveInteger(req.query.limit, DEFAULT_ORDER_LIMIT, MAX_ORDER_LIMIT);
        if (page === null) {
            res.status(400).json({
                success: false,
                message: "Invalid page number.",
            });
            return;
        }
        if (limit === null) {
            res.status(400).json({
                success: false,
                message: `Limit must be between 1 and ${MAX_ORDER_LIMIT}.`,
            });
            return;
        }
        // Match the frontend query parameter: status.
        const statusValue = req.query.status;
        const validFilters = [
            "ALL",
            "ACTIVE",
            "COMPLETED",
            "CANCELLED",
        ];
        if (statusValue !== undefined &&
            (typeof statusValue !== "string" ||
                !validFilters.includes(statusValue))) {
            res.status(400).json({
                success: false,
                message: "Invalid order status filter.",
            });
            return;
        }
        const filter = (statusValue ?? "ALL");
        const statusFilter = filter === "ACTIVE"
            ? { status: { in: [...ACTIVE_ORDER_STATUSES] } }
            : filter === "COMPLETED"
                ? { status: { in: [...COMPLETED_ORDER_STATUSES] } }
                : filter === "CANCELLED"
                    ? { status: { in: [...CANCELLED_ORDER_STATUSES] } }
                    : {};
        const where = {
            userId,
            ...statusFilter,
        };
        // Retrieve filtered order count and all-order status counts.
        const [totalOrders, statusCounts] = await Promise.all([
            prisma.order.count({ where }),
            prisma.order.groupBy({
                by: ["status"],
                where: { userId },
                _count: {
                    _all: true,
                },
            }),
        ]);
        // Summary always represents all customer orders,
        // regardless of the currently selected filter.
        const summary = {
            total: 0,
            active: 0,
            completed: 0,
            cancelled: 0,
        };
        for (const item of statusCounts) {
            const count = item._count._all;
            summary.total += count;
            if (ACTIVE_ORDER_STATUSES.includes(item.status)) {
                summary.active += count;
            }
            else if (COMPLETED_ORDER_STATUSES.includes(item.status)) {
                summary.completed += count;
            }
            else if (item.status === "CANCELLED") {
                summary.cancelled += count;
            }
        }
        const totalPages = Math.max(1, Math.ceil(totalOrders / limit));
        const currentPage = Math.min(page, totalPages);
        const skip = (currentPage - 1) * limit;
        const orders = await prisma.order.findMany({
            where,
            skip,
            take: limit,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
                    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
            message: "Orders fetched successfully.",
            count: totalOrders,
            orders,
            summary,
            pagination: {
                page: currentPage,
                limit,
                totalOrders,
                totalPages,
                hasNextPage: currentPage < totalPages,
                hasPreviousPage: currentPage > 1,
            },
        });
    }
    catch (error) {
        next(error);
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
                    orderBy: { createdAt: "desc" },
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
         * Step 1: Lock the order, then its payment.
         * Payment capture uses the same locking order.
         */
        const cancellation = await prisma.$transaction(async (tx) => {
            const lockedOrders = await tx.$queryRaw `
          SELECT "id"
          FROM "Order"
          WHERE "id" = ${orderId}
            AND "userId" = ${userId}
          FOR UPDATE
        `;
            if (lockedOrders.length !== 1) {
                throw new OrderError("Order not found", 404);
            }
            const order = await tx.order.findFirst({
                where: {
                    id: orderId,
                    userId,
                },
                include: {
                    payments: {
                        orderBy: { createdAt: "desc" },
                    },
                },
            });
            if (!order) {
                throw new OrderError("Order not found", 404);
            }
            const payment = order.payments[0];
            if (!payment) {
                throw new OrderError("Payment record not found", 400);
            }
            await tx.$queryRaw `
          SELECT "id"
          FROM "Payment"
          WHERE "id" = ${payment.id}
          FOR UPDATE
        `;
            // Reload payment after acquiring the lock.
            const latestPayment = await tx.payment.findUnique({
                where: {
                    id: payment.id,
                },
            });
            if (!latestPayment) {
                throw new OrderError("Payment record not found", 404);
            }
            if (!CANCELLABLE_STATUSES.includes(order.status)) {
                throw new OrderError(`This order cannot be cancelled because its status is ${order.status}`, 409);
            }
            const needsRefund = latestPayment.method === "ONLINE" && latestPayment.status === "PAID";
            if (needsRefund && !latestPayment.gatewayPaymentId) {
                throw new OrderError("Razorpay payment ID is missing. Please contact support.", 400);
            }
            /*
             * Mark the order cancelled.
             */
            await tx.order.update({
                where: {
                    id: order.id,
                },
                data: {
                    status: "CANCELLED",
                    cancelledAt: new Date(),
                    cancellationReason: reason,
                },
            });
            /*
             * Restore only stock previously deducted for this order.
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
            const productIds = [...stockByProduct.keys()].sort();
            for (const productId of productIds) {
                const quantities = stockByProduct.get(productId);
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
                        notes: `Stock restored due to cancellation of order ${order.orderNumber}.`,
                    },
                });
            }
            let newPaymentStatus = latestPayment.status;
            if (needsRefund) {
                newPaymentStatus = "REFUND_PENDING";
            }
            else if (latestPayment.status === "PENDING" ||
                latestPayment.status === "COD_PENDING") {
                newPaymentStatus = "CANCELLED";
            }
            await tx.payment.update({
                where: {
                    id: latestPayment.id,
                },
                data: {
                    status: newPaymentStatus,
                },
            });
            return {
                orderId: order.id,
                orderNumber: order.orderNumber,
                paymentId: latestPayment.id,
                gatewayPaymentId: latestPayment.gatewayPaymentId,
                paymentStatus: newPaymentStatus,
                needsRefund,
            };
        }, {
            maxWait: 10000,
            timeout: 20000,
            isolationLevel: "ReadCommitted",
        });
        /*
         * Step 2: Request refund after the transaction commits.
         */
        if (cancellation.needsRefund) {
            try {
                const refund = await requestRazorpayRefund(cancellation.paymentId, cancellation.gatewayPaymentId);
                const refundCompleted = refund.status === "REFUNDED";
                res.status(refundCompleted ? 200 : 202).json({
                    success: true,
                    message: refundCompleted
                        ? "Order cancelled successfully. Your refund has been processed."
                        : "Order cancelled successfully. Your refund is being processed.",
                    orderId: cancellation.orderId,
                    orderNumber: cancellation.orderNumber,
                    paymentStatus: refund.status,
                    refundId: refund.refundId,
                });
                return;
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
        }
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
