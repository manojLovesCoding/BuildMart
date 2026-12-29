import { Prisma } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
class AdminCustomerError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "AdminCustomerError";
        this.statusCode = statusCode;
    }
}
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_PAGE = 100000;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
function handleCustomerError(res, error, next) {
    if (error instanceof AdminCustomerError) {
        res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
        return;
    }
    next(error);
}
function getQueryString(value, fieldName) {
    if (value === undefined) {
        return "";
    }
    if (typeof value !== "string") {
        throw new AdminCustomerError(`Invalid ${fieldName} parameter.`);
    }
    return value.trim();
}
function getPagination(req) {
    const parsePositiveInteger = (value, defaultValue, maximum, fieldName) => {
        if (value === undefined) {
            return defaultValue;
        }
        if (typeof value !== "string" || !/^\d+$/.test(value)) {
            throw new AdminCustomerError(`${fieldName} must be a positive whole number.`);
        }
        const parsed = Number(value);
        if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
            throw new AdminCustomerError(`${fieldName} must be between 1 and ${maximum}.`);
        }
        return parsed;
    };
    const page = parsePositiveInteger(req.query.page, DEFAULT_PAGE, MAX_PAGE, "Page");
    const limit = parsePositiveInteger(req.query.limit, DEFAULT_LIMIT, MAX_LIMIT, "Limit");
    return { page, limit };
}
function getPageDetails(total, requestedPage, limit) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const currentPage = Math.min(requestedPage, totalPages);
    return {
        currentPage,
        page: currentPage,
        limit,
        total,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1,
        skip: (currentPage - 1) * limit,
    };
}
function getCustomerOrderBy(sort) {
    const primaryOrder = sort === "OLDEST"
        ? { createdAt: "asc" }
        : sort === "NAME_ASC"
            ? { name: "asc" }
            : sort === "NAME_DESC"
                ? { name: "desc" }
                : sort === "ORDER_COUNT"
                    ? { orders: { _count: "desc" } }
                    : { createdAt: "desc" };
    return [primaryOrder, { id: "desc" }];
}
function getCustomerId(value) {
    if (typeof value !== "string" || !value.trim()) {
        throw new AdminCustomerError("Customer ID is required.");
    }
    return value.trim();
}
const customerListSelect = {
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
};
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
export const getAdminCustomers = async (req, res, next) => {
    try {
        const search = getQueryString(req.query.search, "search");
        if (search.length > MAX_SEARCH_LENGTH) {
            throw new AdminCustomerError(`Search cannot exceed ${MAX_SEARCH_LENGTH} characters.`);
        }
        const statusValue = getQueryString(req.query.status, "status").toUpperCase();
        const sortValue = getQueryString(req.query.sort, "sort").toUpperCase();
        const validStatuses = [
            "ALL",
            "ACTIVE",
            "INACTIVE",
        ];
        const validSorts = [
            "NEWEST",
            "OLDEST",
            "NAME_ASC",
            "NAME_DESC",
            "ORDER_COUNT",
        ];
        const status = statusValue === "" ? "ALL" : statusValue;
        const sort = sortValue === "" ? "NEWEST" : sortValue;
        if (!validStatuses.includes(status)) {
            throw new AdminCustomerError("Invalid customer status filter.");
        }
        if (!validSorts.includes(sort)) {
            throw new AdminCustomerError("Invalid customer sort option.");
        }
        const { page, limit } = getPagination(req);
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
        const total = await prisma.user.count({ where });
        const pagination = getPageDetails(total, page, limit);
        const customers = await prisma.user.findMany({
            where,
            select: customerListSelect,
            orderBy: getCustomerOrderBy(sort),
            skip: pagination.skip,
            take: limit,
        });
        // Calculate spending only for customers on the current page.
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
            id: customer.id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            isActive: customer.isActive,
            createdAt: customer.createdAt,
            totalOrders: customer._count.orders,
            totalAddresses: customer._count.addresses,
            totalSpent: spendingMap.get(customer.id) ?? "0",
        }));
        res.status(200).json({
            success: true,
            customers: formattedCustomers,
            pagination: {
                currentPage: pagination.currentPage,
                page: pagination.page,
                limit: pagination.limit,
                totalCustomers: total,
                total,
                totalPages: pagination.totalPages,
                hasNextPage: pagination.hasNextPage,
                hasPreviousPage: pagination.hasPreviousPage,
            },
        });
    }
    catch (error) {
        handleCustomerError(res, error, next);
    }
};
/**
 * GET /api/admin/customers/:id
 *
 * Get customer profile, addresses, order summary,
 * spending summary, and recent orders.
 */
export const getAdminCustomerById = async (req, res, next) => {
    try {
        const id = getCustomerId(req.params.id);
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
                    orderBy: [
                        { isDefault: "desc" },
                        { createdAt: "desc" },
                        { id: "desc" },
                    ],
                },
                _count: {
                    select: {
                        orders: true,
                    },
                },
            },
        });
        if (!customer) {
            throw new AdminCustomerError("Customer not found.", 404);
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
                        orderBy: [
                            { createdAt: "desc" },
                            { id: "desc" },
                        ],
                    },
                },
                orderBy: [
                    { createdAt: "desc" },
                    { id: "desc" },
                ],
                take: 5,
            }),
        ]);
        res.status(200).json({
            success: true,
            customer: {
                id: customer.id,
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
                isActive: customer.isActive,
                createdAt: customer.createdAt,
                updatedAt: customer.updatedAt,
                addresses: customer.addresses,
                totalOrders: customer._count.orders,
                totalSpent: paymentSummary._sum.amount ?? new Prisma.Decimal(0),
                recentOrders,
            },
        });
    }
    catch (error) {
        handleCustomerError(res, error, next);
    }
};
/**
 * GET /api/admin/customers/:id/orders
 *
 * Get paginated order history for a customer.
 */
export const getAdminCustomerOrders = async (req, res, next) => {
    try {
        const id = getCustomerId(req.params.id);
        const { page, limit } = getPagination(req);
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
            throw new AdminCustomerError("Customer not found.", 404);
        }
        const where = {
            userId: id,
        };
        const total = await prisma.order.count({ where });
        const pagination = getPageDetails(total, page, limit);
        const orders = await prisma.order.findMany({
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
                    orderBy: [
                        { createdAt: "desc" },
                        { id: "desc" },
                    ],
                },
            },
            orderBy: [
                { createdAt: "desc" },
                { id: "desc" },
            ],
            skip: pagination.skip,
            take: limit,
        });
        res.status(200).json({
            success: true,
            customer,
            orders,
            pagination: {
                currentPage: pagination.currentPage,
                page: pagination.page,
                limit: pagination.limit,
                totalOrders: total,
                total,
                totalPages: pagination.totalPages,
                hasNextPage: pagination.hasNextPage,
                hasPreviousPage: pagination.hasPreviousPage,
            },
        });
    }
    catch (error) {
        handleCustomerError(res, error, next);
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
 */
export const updateAdminCustomerStatus = async (req, res, next) => {
    try {
        const id = getCustomerId(req.params.id);
        const isActive = req.body?.isActive;
        if (typeof isActive !== "boolean") {
            throw new AdminCustomerError("isActive must be a boolean.");
        }
        if (!isActive && req.user?.id === id) {
            throw new AdminCustomerError("You cannot deactivate your own account.", 403);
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
            throw new AdminCustomerError("Customer not found.", 404);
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
        res.status(200).json({
            success: true,
            message: isActive
                ? "Customer activated successfully."
                : "Customer deactivated successfully.",
            customer,
        });
    }
    catch (error) {
        handleCustomerError(res, error, next);
    }
};
