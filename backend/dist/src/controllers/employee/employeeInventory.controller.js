import { Prisma } from "../../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";
class EmployeeInventoryError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "EmployeeInventoryError";
        this.statusCode = statusCode;
    }
}
const getParam = (value) => Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
const getPositiveInteger = (value, fallback, maximum) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
        return fallback;
    }
    return Math.min(parsed, maximum);
};
const handleError = (res, error, fallbackMessage) => {
    if (error instanceof EmployeeInventoryError) {
        res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
        return;
    }
    console.error(fallbackMessage, error);
    res.status(500).json({
        success: false,
        message: fallbackMessage,
    });
};
const getPagination = (req) => {
    const page = getPositiveInteger(req.query.page, 1, 1000000);
    const limit = getPositiveInteger(req.query.limit, 10, 100);
    return {
        page,
        limit,
        skip: (page - 1) * limit,
    };
};
/**
 * GET /api/employee/inventory/summary
 *
 * Retrieve inventory summary statistics.
 */
export const getEmployeeInventorySummary = async (_req, res) => {
    try {
        const [totalProducts, inventoryStats, lowStockRows, outOfStockCount] = await Promise.all([
            prisma.product.count({
                where: {
                    inventory: {
                        isNot: null,
                    },
                },
            }),
            prisma.inventory.aggregate({
                _sum: {
                    quantity: true,
                    minStock: true,
                },
                _count: {
                    _all: true,
                },
            }),
            prisma.$queryRaw `
          SELECT COUNT(*) AS count
          FROM "Inventory"
          WHERE "quantity" > 0
            AND "quantity" <= "minStock"
        `,
            prisma.inventory.count({
                where: {
                    quantity: {
                        equals: 0,
                    },
                },
            }),
        ]);
        res.status(200).json({
            success: true,
            summary: {
                totalProducts,
                totalInventoryRecords: inventoryStats._count._all,
                totalStockQuantity: inventoryStats._sum.quantity ?? new Prisma.Decimal(0),
                totalMinimumStock: inventoryStats._sum.minStock ?? new Prisma.Decimal(0),
                lowStockCount: Number(lowStockRows[0]?.count ?? 0),
                outOfStockCount,
            },
        });
    }
    catch (error) {
        handleError(res, error, "Unable to fetch inventory summary.");
    }
};
/**
 * GET /api/employee/inventory
 *
 * Query:
 * search
 * stockStatus = ALL | LOW_STOCK | OUT_OF_STOCK | IN_STOCK
 * page
 * limit
 * sort = NAME_ASC | NAME_DESC | QUANTITY_ASC | QUANTITY_DESC
 */
export const getEmployeeInventory = async (req, res) => {
    try {
        const { page, limit, skip } = getPagination(req);
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const stockStatus = typeof req.query.stockStatus === "string"
            ? req.query.stockStatus
            : "ALL";
        const sort = typeof req.query.sort === "string" ? req.query.sort : "NAME_ASC";
        if (!["ALL", "LOW_STOCK", "OUT_OF_STOCK", "IN_STOCK"].includes(stockStatus)) {
            throw new EmployeeInventoryError("Invalid stock status filter.");
        }
        if (!["NAME_ASC", "NAME_DESC", "QUANTITY_ASC", "QUANTITY_DESC"].includes(sort)) {
            throw new EmployeeInventoryError("Invalid inventory sort option.");
        }
        const orderBy = sort === "NAME_DESC"
            ? { product: { name: "desc" } }
            : sort === "QUANTITY_ASC"
                ? { quantity: "asc" }
                : sort === "QUANTITY_DESC"
                    ? { quantity: "desc" }
                    : { product: { name: "asc" } };
        const productFilter = {
            isActive: true,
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
                            sku: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                    ],
                }
                : {}),
        };
        if (stockStatus === "LOW_STOCK") {
            const matchingRows = await prisma.$queryRaw `
        SELECT i."id"
        FROM "Inventory" i
        INNER JOIN "Product" p
          ON p."id" = i."productId"
        WHERE p."isActive" = true
          AND i."quantity" > 0
          AND i."quantity" <= i."minStock"
          AND (
            ${search} = ''
            OR p."name" ILIKE ${`%${search}%`}
            OR p."sku" ILIKE ${`%${search}%`}
          )
      `;
            const ids = matchingRows.map((row) => row.id);
            const [total, inventory] = await Promise.all([
                Promise.resolve(ids.length),
                prisma.inventory.findMany({
                    where: {
                        id: {
                            in: ids,
                        },
                    },
                    include: {
                        product: {
                            select: {
                                id: true,
                                name: true,
                                sku: true,
                                brand: true,
                                unit: true,
                                price: true,
                                isActive: true,
                                category: {
                                    select: {
                                        name: true,
                                    },
                                },
                            },
                        },
                    },
                    orderBy,
                    skip,
                    take: limit,
                }),
            ]);
            res.status(200).json({
                success: true,
                inventory,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.ceil(total / limit),
                },
            });
            return;
        }
        const where = {
            product: productFilter,
        };
        if (stockStatus === "OUT_OF_STOCK") {
            where.quantity = { equals: 0 };
        }
        else if (stockStatus === "IN_STOCK") {
            where.quantity = { gt: 0 };
        }
        const [total, inventory] = await Promise.all([
            prisma.inventory.count({ where }),
            prisma.inventory.findMany({
                where,
                include: {
                    product: {
                        select: {
                            id: true,
                            name: true,
                            sku: true,
                            brand: true,
                            unit: true,
                            price: true,
                            isActive: true,
                            category: {
                                select: {
                                    name: true,
                                },
                            },
                        },
                    },
                },
                orderBy,
                skip,
                take: limit,
            }),
        ]);
        res.status(200).json({
            success: true,
            inventory,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
    catch (error) {
        handleError(res, error, "Unable to fetch inventory.");
    }
};
/**
 * GET /api/employee/inventory/:productId
 *
 * Retrieve inventory details for a product.
 */
export const getEmployeeInventoryByProductId = async (req, res) => {
    try {
        const productId = getParam(req.params.productId);
        if (!productId) {
            throw new EmployeeInventoryError("Product ID is required.");
        }
        const inventory = await prisma.inventory.findUnique({
            where: {
                productId,
            },
            include: {
                product: {
                    include: {
                        category: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                        images: {
                            orderBy: {
                                isPrimary: "desc",
                            },
                        },
                    },
                },
            },
        });
        if (!inventory || !inventory.product.isActive) {
            throw new EmployeeInventoryError("Inventory record not found.", 404);
        }
        res.status(200).json({
            success: true,
            inventory,
        });
    }
    catch (error) {
        handleError(res, error, "Unable to fetch inventory details.");
    }
};
/**
 * GET /api/employee/inventory/:productId/movements
 *
 * Retrieve paginated stock movement history.
 */
export const getEmployeeInventoryMovements = async (req, res) => {
    try {
        const productId = getParam(req.params.productId);
        const { page, limit, skip } = getPagination(req);
        if (!productId) {
            throw new EmployeeInventoryError("Product ID is required.");
        }
        const inventory = await prisma.inventory.findUnique({
            where: {
                productId,
            },
            select: {
                productId: true,
                product: {
                    select: {
                        isActive: true,
                    },
                },
            },
        });
        if (!inventory || !inventory.product.isActive) {
            throw new EmployeeInventoryError("Inventory record not found.", 404);
        }
        const where = {
            productId,
        };
        const [total, movements] = await Promise.all([
            prisma.stockMovement.count({ where }),
            prisma.stockMovement.findMany({
                where,
                orderBy: {
                    createdAt: "desc",
                },
                skip,
                take: limit,
            }),
        ]);
        res.status(200).json({
            success: true,
            movements,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
    catch (error) {
        handleError(res, error, "Unable to fetch stock movements.");
    }
};
