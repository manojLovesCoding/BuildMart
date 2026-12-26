import { Prisma } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
function getQueryString(value) {
    return typeof value === "string" ? value.trim() : "";
}
function getPagination(req) {
    const parsePositiveInteger = (value, defaultValue) => {
        if (value === undefined) {
            return defaultValue;
        }
        // Handle query parsers that return arrays.
        const rawValue = Array.isArray(value) ? value[0] : value;
        if (typeof rawValue !== "string" && typeof rawValue !== "number") {
            throw new Error("Page and limit must be positive integers.");
        }
        const normalized = String(rawValue).trim();
        if (!/^\d+$/.test(normalized)) {
            throw new Error("Page and limit must be positive integers.");
        }
        const parsed = Number(normalized);
        if (!Number.isSafeInteger(parsed) || parsed < 1) {
            throw new Error("Page and limit must be positive integers.");
        }
        return parsed;
    };
    const page = parsePositiveInteger(req.query.page, 1);
    const requestedLimit = parsePositiveInteger(req.query.limit, 10);
    const limit = Math.min(requestedLimit, 100);
    return {
        page,
        limit,
        skip: (page - 1) * limit,
    };
}
function handleError(res, error, fallbackMessage) {
    if (error instanceof Error) {
        if (error.message === "Page and limit must be positive integers.") {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }
    }
    console.error(fallbackMessage, error);
    return res.status(500).json({
        success: false,
        message: fallbackMessage,
    });
}
/**
 * GET /api/admin/customers
 *
 * Query:
 * search
 * status = ALL | ACTIVE | INACTIVE
 * sort = NEWEST | OLDEST | NAME_ASC | NAME_DESC | ORDER_COUNT
 * page
 * limit
 */
export const getAdminCustomers = async (req, res) => {
    try {
        const search = getQueryString(req.query.search);
        const statusValue = getQueryString(req.query.status).toUpperCase();
        const sortValue = getQueryString(req.query.sort).toUpperCase();
        const status = statusValue === "" ? "ALL" : statusValue;
        const sort = sortValue === "" ? "NEWEST" : sortValue;
        if (!["ALL", "ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer status filter.",
            });
        }
        if (!["NEWEST", "OLDEST", "NAME_ASC", "NAME_DESC", "ORDER_COUNT"].includes(sort)) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer sort option.",
            });
        }
        const { page, limit, skip } = getPagination(req);
        const where = {
            role: "CUSTOMER",
            ...(search
                ? {
                    OR: [
                        {
                            name: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                        {
                            email: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                        {
                            phone: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                    ],
                }
                : {}),
            ...(status === "ACTIVE"
                ? { isActive: true }
                : status === "INACTIVE"
                    ? { isActive: false }
                    : {}),
        };
        const orderBy = sort === "OLDEST"
            ? { createdAt: "asc" }
            : sort === "NAME_ASC"
                ? { name: "asc" }
                : sort === "NAME_DESC"
                    ? { name: "desc" }
                    : sort === "ORDER_COUNT"
                        ? { orders: { _count: "desc" } }
                        : { createdAt: "desc" };
        const [customers, total] = await Promise.all([
            prisma.user.findMany({
                where,
                select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                    isActive: true,
                    createdAt: true,
                    _count: {
                        select: {
                            orders: true,
                            addresses: true,
                        },
                    },
                },
                orderBy,
                skip,
                take: limit,
            }),
            prisma.user.count({ where }),
        ]);
        // Calculate spending only for the customers on the current page.
        const customerIds = customers.map((customer) => customer.id);
        const spendingRows = customerIds.length > 0
            ? await prisma.$queryRaw `
            SELECT
              o."userId",
              COALESCE(SUM(p."amount"), 0)::text AS "totalSpent"
            FROM "Order" o
            INNER JOIN "Payment" p
              ON p."orderId" = o."id"
            WHERE o."userId" IN (${Prisma.join(customerIds)})
              AND p."status" IN ('PAID', 'COD_COLLECTED')
            GROUP BY o."userId"
          `
            : [];
        const spendingMap = new Map(spendingRows.map((row) => [row.userId, row.totalSpent]));
        const formattedCustomers = customers.map((customer) => ({
            ...customer,
            totalOrders: customer._count.orders,
            totalAddresses: customer._count.addresses,
            totalSpent: spendingMap.get(customer.id) ?? "0",
            _count: undefined,
        }));
        return res.status(200).json({
            success: true,
            customers: formattedCustomers,
            pagination: {
                currentPage: page,
                page,
                limit,
                totalCustomers: total,
                total,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page < Math.ceil(total / limit),
                hasPreviousPage: page > 1,
            },
        });
    }
    catch (error) {
        return handleError(res, error, "Failed to fetch customers.");
    }
};
/**
 * GET /api/admin/customers/:id
 *
 * Get customer profile, addresses, order summary,
 * spending summary, and recent orders.
 */
export const getAdminCustomerById = async (req, res) => {
    try {
        const id = String(req.params.id ?? "");
        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Customer ID is required.",
            });
        }
        const customer = await prisma.user.findFirst({
            where: {
                id,
                role: "CUSTOMER",
            },
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                isActive: true,
                createdAt: true,
                updatedAt: true,
                addresses: {
                    orderBy: {
                        isDefault: "desc",
                    },
                },
                _count: {
                    select: {
                        orders: true,
                    },
                },
            },
        });
        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found.",
            });
        }
        const [paymentSummary, recentOrders] = await Promise.all([
            prisma.payment.aggregate({
                where: {
                    order: {
                        userId: id,
                    },
                    status: {
                        in: ["PAID", "COD_COLLECTED"],
                    },
                },
                _sum: {
                    amount: true,
                },
            }),
            prisma.order.findMany({
                where: {
                    userId: id,
                },
                select: {
                    id: true,
                    orderNumber: true,
                    status: true,
                    fulfillmentType: true,
                    totalAmount: true,
                    createdAt: true,
                    payments: {
                        select: {
                            method: true,
                            status: true,
                            amount: true,
                        },
                    },
                },
                orderBy: {
                    createdAt: "desc",
                },
                take: 5,
            }),
        ]);
        return res.status(200).json({
            success: true,
            customer: {
                ...customer,
                totalOrders: customer._count.orders,
                totalSpent: paymentSummary._sum.amount ?? new Prisma.Decimal(0),
                recentOrders,
                _count: undefined,
            },
        });
    }
    catch (error) {
        console.error("Get admin customer error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch customer details.",
        });
    }
};
/**
 * GET /api/admin/customers/:id/orders
 *
 * Get paginated order history for a customer.
 */
export const getAdminCustomerOrders = async (req, res) => {
    try {
        const id = String(req.params.id ?? "");
        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Customer ID is required.",
            });
        }
        const { page, limit, skip } = getPagination(req);
        const customer = await prisma.user.findFirst({
            where: {
                id,
                role: "CUSTOMER",
            },
            select: {
                id: true,
                name: true,
                email: true,
            },
        });
        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found.",
            });
        }
        const where = {
            userId: id,
        };
        const [orders, total] = await Promise.all([
            prisma.order.findMany({
                where,
                include: {
                    items: {
                        select: {
                            id: true,
                            productName: true,
                            sku: true,
                            unit: true,
                            quantity: true,
                            width: true,
                            height: true,
                            totalPrice: true,
                        },
                    },
                    payments: {
                        select: {
                            id: true,
                            method: true,
                            status: true,
                            amount: true,
                            transactionId: true,
                            gatewayPaymentId: true,
                            gatewayRefundId: true,
                        },
                    },
                },
                orderBy: {
                    createdAt: "desc",
                },
                skip,
                take: limit,
            }),
            prisma.order.count({ where }),
        ]);
        return res.status(200).json({
            success: true,
            customer,
            orders,
            pagination: {
                currentPage: page,
                page,
                limit,
                totalOrders: total,
                total,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page < Math.ceil(total / limit),
                hasPreviousPage: page > 1,
            },
        });
    }
    catch (error) {
        return handleError(res, error, "Failed to fetch customer orders.");
    }
};
/**
 * PATCH /api/admin/customers/:id/status
 *
 * Body:
 * {
 *   "isActive": false
 * }
 *
 * Only CUSTOMER accounts can be updated.
 * Admin accounts cannot be modified through this endpoint.
 */
export const updateAdminCustomerStatus = async (req, res) => {
    try {
        const id = String(req.params.id ?? "");
        const { isActive } = req.body;
        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Customer ID is required.",
            });
        }
        if (typeof isActive !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "isActive must be a boolean.",
            });
        }
        if (!isActive && req.user?.id === id) {
            return res.status(403).json({
                success: false,
                message: "You cannot deactivate your own account.",
            });
        }
        const existingCustomer = await prisma.user.findFirst({
            where: {
                id,
                role: "CUSTOMER",
            },
            select: {
                id: true,
                isActive: true,
            },
        });
        if (!existingCustomer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found.",
            });
        }
        const customer = await prisma.user.update({
            where: {
                id,
            },
            data: {
                isActive,
            },
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
                isActive: true,
                updatedAt: true,
            },
        });
        return res.status(200).json({
            success: true,
            message: isActive
                ? "Customer activated successfully."
                : "Customer deactivated successfully.",
            customer,
        });
    }
    catch (error) {
        console.error("Update admin customer status error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update customer status.",
        });
    }
};
