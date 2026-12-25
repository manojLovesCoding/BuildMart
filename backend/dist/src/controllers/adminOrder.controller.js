import { FulfillmentType, OrderStatus } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
class AdminOrderError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "AdminOrderError";
        this.statusCode = statusCode;
    }
}
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const ALLOWED_STATUS_TRANSITIONS = {
    [OrderStatus.PLACED]: [OrderStatus.CONFIRMED],
    [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING],
    [OrderStatus.PROCESSING]: [OrderStatus.PACKED],
    [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
    [OrderStatus.READY_FOR_PICKUP]: [OrderStatus.COLLECTED],
};
const parsePositiveInteger = (value, fallback) => {
    if (typeof value !== "string" || !/^\d+$/.test(value)) {
        return fallback;
    }
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};
const isOrderStatus = (value) => {
    return (typeof value === "string" &&
        Object.values(OrderStatus).includes(value));
};
const getOrderSearchFilter = (search) => {
    return {
        OR: [
            {
                orderNumber: {
                    contains: search,
                    mode: "insensitive",
                },
            },
            {
                deliveryName: {
                    contains: search,
                    mode: "insensitive",
                },
            },
            {
                deliveryPhone: {
                    contains: search,
                    mode: "insensitive",
                },
            },
            {
                city: {
                    contains: search,
                    mode: "insensitive",
                },
            },
            {
                postalCode: {
                    contains: search,
                    mode: "insensitive",
                },
            },
            {
                user: {
                    name: {
                        contains: search,
                        mode: "insensitive",
                    },
                },
            },
            {
                user: {
                    email: {
                        contains: search,
                        mode: "insensitive",
                    },
                },
            },
            {
                user: {
                    phone: {
                        contains: search,
                        mode: "insensitive",
                    },
                },
            },
            {
                items: {
                    some: {
                        productName: {
                            contains: search,
                            mode: "insensitive",
                        },
                    },
                },
            },
        ],
    };
};
/**
 * GET /api/admin/orders
 *
 * Get all customer orders with search, filtering and pagination.
 */
export const getAdminOrders = async (req, res) => {
    try {
        const page = parsePositiveInteger(req.query.page, DEFAULT_PAGE);
        const requestedLimit = parsePositiveInteger(req.query.limit, DEFAULT_LIMIT);
        const limit = Math.min(requestedLimit, MAX_LIMIT);
        const skip = (page - 1) * limit;
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const status = typeof req.query.status === "string"
            ? req.query.status.trim().toUpperCase()
            : "";
        if (status && status !== "ALL" && !isOrderStatus(status)) {
            throw new AdminOrderError("Invalid order status.");
        }
        const where = {};
        if (status && status !== "ALL") {
            where.status = status;
        }
        if (search) {
            Object.assign(where, getOrderSearchFilter(search));
        }
        const [orders, totalOrders] = await Promise.all([
            prisma.order.findMany({
                where,
                skip,
                take: limit,
                orderBy: {
                    createdAt: "desc",
                },
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            phone: true,
                        },
                    },
                    payments: {
                        orderBy: {
                            createdAt: "desc",
                        },
                        select: {
                            id: true,
                            method: true,
                            status: true,
                            amount: true,
                            gatewayPaymentId: true,
                            gatewayRefundId: true,
                            createdAt: true,
                            updatedAt: true,
                        },
                    },
                    _count: {
                        select: {
                            items: true,
                        },
                    },
                },
            }),
            prisma.order.count({ where }),
        ]);
        const totalPages = Math.ceil(totalOrders / limit);
        res.status(200).json({
            success: true,
            orders,
            pagination: {
                page,
                limit,
                totalOrders,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1,
            },
        });
    }
    catch (error) {
        if (error instanceof AdminOrderError) {
            res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
            return;
        }
        console.error("Get admin orders error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve orders.",
        });
    }
};
/**
 * GET /api/admin/orders/:id
 *
 * Get complete details of a specific customer order.
 */
export const getAdminOrderById = async (req, res) => {
    try {
        const id = req.params.id;
        if (typeof id !== "string" || !id.trim()) {
            throw new AdminOrderError("A valid order ID is required.");
        }
        const order = await prisma.order.findUnique({
            where: {
                id,
            },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        phone: true,
                        role: true,
                    },
                },
                address: true,
                items: {
                    orderBy: {
                        id: "asc",
                    },
                    include: {
                        product: {
                            select: {
                                id: true,
                                name: true,
                                sku: true,
                                slug: true,
                            },
                        },
                    },
                },
                payments: {
                    orderBy: {
                        createdAt: "desc",
                    },
                },
            },
        });
        if (!order) {
            throw new AdminOrderError("Order not found.", 404);
        }
        res.status(200).json({
            success: true,
            order,
        });
    }
    catch (error) {
        if (error instanceof AdminOrderError) {
            res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
            return;
        }
        console.error("Get admin order details error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve order details.",
        });
    }
};
/**
 * PATCH /api/admin/orders/:id/status
 *
 * Update an order's fulfillment status.
 *
 * Cancellation and refunds are deliberately excluded.
 * They must use the dedicated cancellation/refund workflow.
 */
export const updateAdminOrderStatus = async (req, res) => {
    try {
        const id = req.params.id;
        const { status } = req.body;
        if (typeof id !== "string" || !id.trim()) {
            throw new AdminOrderError("A valid order ID is required.");
        }
        if (!isOrderStatus(status)) {
            throw new AdminOrderError("A valid order status is required.");
        }
        if (status === OrderStatus.CANCELLED) {
            throw new AdminOrderError("Orders cannot be cancelled through this endpoint. Use the dedicated cancellation and refund workflow.");
        }
        const updatedOrder = await prisma.$transaction(async (tx) => {
            // Lock the order row to prevent concurrent status updates.
            const lockedOrders = await tx.$queryRaw `
          SELECT "id"
          FROM "Order"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
            if (lockedOrders.length === 0) {
                throw new AdminOrderError("Order not found.", 404);
            }
            const existingOrder = await tx.order.findUnique({
                where: {
                    id,
                },
                select: {
                    id: true,
                    status: true,
                    fulfillmentType: true,
                },
            });
            if (!existingOrder) {
                throw new AdminOrderError("Order not found.", 404);
            }
            if (existingOrder.status === status) {
                throw new AdminOrderError("The order already has this status.");
            }
            let allowedTransitions = ALLOWED_STATUS_TRANSITIONS[existingOrder.status] ?? [];
            // PACKED has different next statuses depending on fulfillment.
            if (existingOrder.status === OrderStatus.PACKED) {
                allowedTransitions =
                    existingOrder.fulfillmentType === FulfillmentType.HOME_DELIVERY
                        ? [OrderStatus.SHIPPED]
                        : [OrderStatus.READY_FOR_PICKUP];
            }
            if (!allowedTransitions.includes(status)) {
                throw new AdminOrderError(`Cannot change order status from ${existingOrder.status} to ${status}.`);
            }
            return tx.order.update({
                where: {
                    id,
                },
                data: {
                    status,
                },
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            phone: true,
                        },
                    },
                    items: true,
                    payments: {
                        orderBy: {
                            createdAt: "desc",
                        },
                    },
                },
            });
        }, {
            maxWait: 5000,
            timeout: 10000,
        });
        res.status(200).json({
            success: true,
            message: "Order status updated successfully.",
            order: updatedOrder,
        });
    }
    catch (error) {
        if (error instanceof AdminOrderError) {
            res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
            return;
        }
        console.error("Update admin order status error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to update order status.",
        });
    }
};
