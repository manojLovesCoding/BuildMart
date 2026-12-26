import { Prisma, StockMovementType } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
import { randomUUID } from "node:crypto";
class AdminInventoryError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "AdminInventoryError";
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
const getDecimal = (value, fieldName, allowZero = false) => {
    if ((typeof value !== "number" && typeof value !== "string") ||
        (typeof value === "string" && value.trim().length === 0)) {
        throw new AdminInventoryError(`${fieldName} must be a valid number.`);
    }
    let parsed;
    try {
        parsed = new Prisma.Decimal(value);
    }
    catch {
        throw new AdminInventoryError(`${fieldName} must be a valid number.`);
    }
    if (!parsed.isFinite()) {
        throw new AdminInventoryError(`${fieldName} must be a valid number.`);
    }
    if (allowZero ? parsed.isNegative() : !parsed.isPositive()) {
        throw new AdminInventoryError(allowZero
            ? `${fieldName} cannot be negative.`
            : `${fieldName} must be greater than zero.`);
    }
    if (parsed.decimalPlaces() > 3) {
        throw new AdminInventoryError(`${fieldName} cannot have more than 3 decimal places.`);
    }
    return parsed;
};
const handleError = (res, error, fallbackMessage) => {
    if (error instanceof AdminInventoryError) {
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
 * GET /api/admin/inventory/summary
 */
export const getAdminInventorySummary = async (_req, res) => {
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
 * GET /api/admin/inventory
 *
 * Query:
 * search
 * stockStatus = ALL | LOW_STOCK | OUT_OF_STOCK | IN_STOCK
 * page
 * limit
 * sort = NAME_ASC | NAME_DESC | QUANTITY_ASC | QUANTITY_DESC
 */
export const getAdminInventory = async (req, res) => {
    try {
        const { page, limit, skip } = getPagination(req);
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const stockStatus = typeof req.query.stockStatus === "string" ? req.query.stockStatus : "ALL";
        const sort = typeof req.query.sort === "string" ? req.query.sort : "NAME_ASC";
        if (!["ALL", "LOW_STOCK", "OUT_OF_STOCK", "IN_STOCK"].includes(stockStatus)) {
            throw new AdminInventoryError("Invalid stock status filter.");
        }
        if (!["NAME_ASC", "NAME_DESC", "QUANTITY_ASC", "QUANTITY_DESC"].includes(sort)) {
            throw new AdminInventoryError("Invalid inventory sort option.");
        }
        const orderBy = sort === "NAME_DESC"
            ? { product: { name: "desc" } }
            : sort === "QUANTITY_ASC"
                ? { quantity: "asc" }
                : sort === "QUANTITY_DESC"
                    ? { quantity: "desc" }
                    : { product: { name: "asc" } };
        const productFilter = search
            ? {
                isActive: true,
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
            : {
                isActive: true,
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
            where.quantity = {
                equals: 0,
            };
        }
        else if (stockStatus === "IN_STOCK") {
            where.quantity = {
                gt: 0,
            };
        }
        const [total, inventory] = await Promise.all([
            prisma.inventory.count({
                where,
            }),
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
 * GET /api/admin/inventory/:productId
 */
export const getAdminInventoryByProductId = async (req, res) => {
    try {
        const productId = getParam(req.params.productId);
        if (!productId) {
            throw new AdminInventoryError("Product ID is required.");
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
        if (!inventory) {
            throw new AdminInventoryError("Inventory record not found.", 404);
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
 * GET /api/admin/inventory/:productId/movements
 */
export const getAdminInventoryMovements = async (req, res) => {
    try {
        const productId = getParam(req.params.productId);
        const { page, limit, skip } = getPagination(req);
        if (!productId) {
            throw new AdminInventoryError("Product ID is required.");
        }
        const inventory = await prisma.inventory.findUnique({
            where: {
                productId,
            },
            select: {
                productId: true,
            },
        });
        if (!inventory) {
            throw new AdminInventoryError("Inventory record not found.", 404);
        }
        const where = {
            productId,
        };
        const [total, movements] = await Promise.all([
            prisma.stockMovement.count({
                where,
            }),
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
/**
 * PATCH /api/admin/inventory/:productId/adjust
 *
 * Body:
 * {
 *   "type": "ADJUSTMENT_IN" | "ADJUSTMENT_OUT",
 *   "quantity": 10,
 *   "notes": "Additional stock received"
 * }
 */
export const adjustInventory = async (req, res) => {
    try {
        const productId = getParam(req.params.productId);
        const { type, quantity: rawQuantity, notes: rawNotes } = req.body;
        if (!productId) {
            throw new AdminInventoryError("Product ID is required.");
        }
        if (type !== StockMovementType.ADJUSTMENT_IN &&
            type !== StockMovementType.ADJUSTMENT_OUT) {
            throw new AdminInventoryError("Invalid stock adjustment type.");
        }
        const quantity = getDecimal(rawQuantity, "Quantity");
        if (typeof rawNotes !== "string" ||
            rawNotes.trim().length < 5 ||
            rawNotes.trim().length > 500) {
            throw new AdminInventoryError("Please provide an adjustment reason between 5 and 500 characters.");
        }
        const notes = rawNotes.trim();
        const inventory = await prisma.$transaction(async (tx) => {
            // Serialize stock adjustments and other stock mutations.
            const lockedRows = await tx.$queryRaw `
          SELECT "productId"
          FROM "Inventory"
          WHERE "productId" = ${productId}
          FOR UPDATE
        `;
            if (lockedRows.length !== 1) {
                throw new AdminInventoryError("Inventory record not found.", 404);
            }
            const currentInventory = await tx.inventory.findUnique({
                where: {
                    productId,
                },
            });
            if (!currentInventory) {
                throw new AdminInventoryError("Inventory record not found.", 404);
            }
            const newQuantity = type === StockMovementType.ADJUSTMENT_IN
                ? currentInventory.quantity.plus(quantity)
                : currentInventory.quantity.minus(quantity);
            if (newQuantity.isNegative()) {
                throw new AdminInventoryError(`Insufficient stock. Available: ${currentInventory.quantity.toString()}.`, 409);
            }
            const updatedInventory = await tx.inventory.update({
                where: {
                    productId,
                },
                data: {
                    quantity: newQuantity,
                },
            });
            await tx.stockMovement.create({
                data: {
                    productId,
                    type,
                    quantity,
                    reference: `MANUAL-ADJUSTMENT-${randomUUID()}`,
                    notes,
                },
            });
            return updatedInventory;
        }, {
            maxWait: 10000,
            timeout: 15000,
            isolationLevel: "ReadCommitted",
        });
        res.status(200).json({
            success: true,
            message: type === StockMovementType.ADJUSTMENT_IN
                ? "Stock increased successfully."
                : "Stock decreased successfully.",
            inventory,
        });
    }
    catch (error) {
        handleError(res, error, "Unable to adjust inventory.");
    }
};
/**
 * PATCH /api/admin/inventory/:productId/min-stock
 *
 * Body:
 * {
 *   "minStock": 15
 * }
 */
export const updateInventoryMinStock = async (req, res) => {
    try {
        const productId = getParam(req.params.productId);
        if (!productId) {
            throw new AdminInventoryError("Product ID is required.");
        }
        const minStock = getDecimal(req.body.minStock, "Minimum stock", true);
        const inventory = await prisma.inventory
            .update({
            where: {
                productId,
            },
            data: {
                minStock,
            },
        })
            .catch((error) => {
            if (error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === "P2025") {
                throw new AdminInventoryError("Inventory record not found.", 404);
            }
            throw error;
        });
        res.status(200).json({
            success: true,
            message: "Minimum stock updated successfully.",
            inventory,
        });
    }
    catch (error) {
        handleError(res, error, "Unable to update minimum stock.");
    }
};
