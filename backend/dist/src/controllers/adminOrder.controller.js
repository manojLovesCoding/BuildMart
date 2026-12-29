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
const MAX_PAGE = 100000;
const MAX_SEARCH_LENGTH = 100;
const ALLOWED_STATUS_TRANSITIONS = {
    [OrderStatus.PLACED]: [OrderStatus.CONFIRMED],
    [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING],
    [OrderStatus.PROCESSING]: [OrderStatus.PACKED],
    [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
    [OrderStatus.READY_FOR_PICKUP]: [OrderStatus.COLLECTED],
};
const parsePositiveInteger = (value, fallback, maximum) => {
    if (value === undefined) {
        return fallback;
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
export const getAdminOrders = async (req, res, next) => {
    try {
        const page = parsePositiveInteger(req.query.page, DEFAULT_PAGE, MAX_PAGE);
        const limit = parsePositiveInteger(req.query.limit, DEFAULT_LIMIT, MAX_LIMIT);
        if (page === null) {
            throw new AdminOrderError("Invalid page number.");
        }
        if (limit === null) {
            throw new AdminOrderError(`Limit must be between 1 and ${MAX_LIMIT}.`);
        }
        // Validate search input.
        const searchValue = req.query.search;
        if (searchValue !== undefined && typeof searchValue !== "string") {
            throw new AdminOrderError("Invalid search parameter.");
        }
        const search = typeof searchValue === "string" ? searchValue.trim() : "";
        if (search.length > MAX_SEARCH_LENGTH) {
            throw new AdminOrderError(`Search cannot exceed ${MAX_SEARCH_LENGTH} characters.`);
        }
        // Validate status input.
        const statusValue = req.query.status;
        if (statusValue !== undefined && typeof statusValue !== "string") {
            throw new AdminOrderError("Invalid order status.");
        }
        const status = typeof statusValue === "string" ? statusValue.trim().toUpperCase() : "";
        if (status && status !== "ALL" && !isOrderStatus(status)) {
            throw new AdminOrderError("Invalid order status.");
        }
        // Build database filters.
        const where = {};
        if (status && status !== "ALL") {
            where.status = status;
        }
        if (search) {
            Object.assign(where, getOrderSearchFilter(search));
        }
        // Count matching records before pagination.
        const totalOrders = await prisma.order.count({ where });
        const totalPages = Math.max(1, Math.ceil(totalOrders / limit));
        // Keep requested page within available pages.
        const currentPage = Math.min(page, totalPages);
        const skip = (currentPage - 1) * limit;
        const orders = await prisma.order.findMany({
            where,
            skip,
            take: limit,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
                    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
        });
        res.status(200).json({
            success: true,
            orders,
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
        if (error instanceof AdminOrderError) {
            res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
            return;
        }
        next(error);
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
