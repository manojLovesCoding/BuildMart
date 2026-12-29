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
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_PAGE = 100000;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
const getQueryString = (value, fieldName, fallback = "") => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value !== "string") {
        throw new AdminInventoryError(`Invalid ${fieldName} parameter.`);
    }
    return value.trim();
};
const getParam = (value, fieldName) => {
    if (typeof value !== "string" || !value.trim()) {
        throw new AdminInventoryError(`${fieldName} is required.`);
    }
    return value.trim();
};
const getPagination = (req) => {
    const rawPage = getQueryString(req.query.page, "page");
    const rawLimit = getQueryString(req.query.limit, "limit");
    const page = rawPage === "" ? DEFAULT_PAGE : Number(rawPage);
    const limit = rawLimit === "" ? DEFAULT_LIMIT : Number(rawLimit);
    if (!/^\d+$/.test(rawPage || String(DEFAULT_PAGE)) ||
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > MAX_PAGE) {
        throw new AdminInventoryError(`Page must be an integer between 1 and ${MAX_PAGE}.`);
    }
    if (!/^\d+$/.test(rawLimit || String(DEFAULT_LIMIT)) ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > MAX_LIMIT) {
        throw new AdminInventoryError(`Limit must be an integer between 1 and ${MAX_LIMIT}.`);
    }
    return {
        page,
        limit,
    };
};
const getPageDetails = (total, requestedPage, limit) => {
    const totalPages = Math.ceil(total / limit);
    const page = Math.min(requestedPage, Math.max(totalPages, 1));
    return {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
        skip: (page - 1) * limit,
    };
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
const getInventoryOrderBy = (sort) => {
    switch (sort) {
        case "NAME_DESC":
            return [{ product: { name: "desc" } }, { id: "desc" }];
        case "QUANTITY_ASC":
            return [{ quantity: "asc" }, { id: "asc" }];
        case "QUANTITY_DESC":
            return [{ quantity: "desc" }, { id: "desc" }];
        case "NAME_ASC":
        default:
            return [{ product: { name: "asc" } }, { id: "asc" }];
    }
};
const inventoryProductSelect = {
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
};
/**
 * GET /api/admin/inventory/summary
 */
export const getAdminInventorySummary = async (_req, res, next) => {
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
        next(error);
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
export const getAdminInventory = async (req, res, next) => {
    try {
        const { page: requestedPage, limit } = getPagination(req);
        const search = getQueryString(req.query.search, "search");
        if (search.length > MAX_SEARCH_LENGTH) {
            throw new AdminInventoryError(`Search cannot exceed ${MAX_SEARCH_LENGTH} characters.`);
        }
        const stockStatus = getQueryString(req.query.stockStatus, "stock status", "ALL");
        const sort = getQueryString(req.query.sort, "sort", "NAME_ASC");
        if (!["ALL", "LOW_STOCK", "OUT_OF_STOCK", "IN_STOCK"].includes(stockStatus)) {
            throw new AdminInventoryError("Invalid stock status filter.");
        }
        if (!["NAME_ASC", "NAME_DESC", "QUANTITY_ASC", "QUANTITY_DESC"].includes(sort)) {
            throw new AdminInventoryError("Invalid inventory sort option.");
        }
        const orderBy = getInventoryOrderBy(sort);
        // LOW_STOCK requires a column-to-column comparison.
        // Count and paginate in PostgreSQL instead of loading every matching ID.
        if (stockStatus === "LOW_STOCK") {
            const [countRows] = await Promise.all([
                prisma.$queryRaw `
          SELECT COUNT(*) AS count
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
        `,
            ]);
            const total = Number(countRows[0]?.count ?? 0);
            const pagination = getPageDetails(total, requestedPage, limit);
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
        ORDER BY
          CASE WHEN ${sort} = 'NAME_ASC'
            THEN LOWER(p."name") END ASC NULLS LAST,
          CASE WHEN ${sort} = 'NAME_DESC'
            THEN LOWER(p."name") END DESC NULLS LAST,
          CASE WHEN ${sort} = 'QUANTITY_ASC'
            THEN i."quantity" END ASC NULLS LAST,
          CASE WHEN ${sort} = 'QUANTITY_DESC'
            THEN i."quantity" END DESC NULLS LAST,
          i."id" ASC
        LIMIT ${limit}
        OFFSET ${pagination.skip}
      `;
            const ids = matchingRows.map((row) => row.id);
            const inventoryRows = ids.length
                ? await prisma.inventory.findMany({
                    where: {
                        id: {
                            in: ids,
                        },
                    },
                    include: {
                        product: {
                            select: inventoryProductSelect,
                        },
                    },
                })
                : [];
            // findMany does not guarantee the order of IDs supplied in an IN clause.
            const inventoryById = new Map(inventoryRows.map((item) => [item.id, item]));
            const inventory = ids
                .map((id) => inventoryById.get(id))
                .filter((item) => item !== undefined);
            res.status(200).json({
                success: true,
                inventory,
                pagination: {
                    page: pagination.page,
                    limit: pagination.limit,
                    total: pagination.total,
                    totalPages: pagination.totalPages,
                    hasNextPage: pagination.hasNextPage,
                    hasPreviousPage: pagination.hasPreviousPage,
                },
            });
            return;
        }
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
        const total = await prisma.inventory.count({
            where,
        });
        const pagination = getPageDetails(total, requestedPage, limit);
        const inventory = await prisma.inventory.findMany({
            where,
            include: {
                product: {
                    select: inventoryProductSelect,
                },
            },
            orderBy,
            skip: pagination.skip,
            take: limit,
        });
        res.status(200).json({
            success: true,
            inventory,
            pagination: {
                page: pagination.page,
                limit: pagination.limit,
                total: pagination.total,
                totalPages: pagination.totalPages,
                hasNextPage: pagination.hasNextPage,
                hasPreviousPage: pagination.hasPreviousPage,
            },
        });
    }
    catch (error) {
        next(error);
    }
};
/**
 * GET /api/admin/inventory/:productId
 */
export const getAdminInventoryByProductId = async (req, res, next) => {
    try {
        const productId = getParam(req.params.productId, "Product ID");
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
        next(error);
    }
};
/**
 * GET /api/admin/inventory/:productId/movements
 */
export const getAdminInventoryMovements = async (req, res, next) => {
    try {
        const productId = getParam(req.params.productId, "Product ID");
        const { page: requestedPage, limit } = getPagination(req);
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
        const total = await prisma.stockMovement.count({
            where,
        });
        const pagination = getPageDetails(total, requestedPage, limit);
        const movements = await prisma.stockMovement.findMany({
            where,
            orderBy: [
                {
                    createdAt: "desc",
                },
                {
                    id: "desc",
                },
            ],
            skip: pagination.skip,
            take: limit,
        });
        res.status(200).json({
            success: true,
            movements,
            pagination: {
                page: pagination.page,
                limit: pagination.limit,
                total: pagination.total,
                totalPages: pagination.totalPages,
                hasNextPage: pagination.hasNextPage,
                hasPreviousPage: pagination.hasPreviousPage,
            },
        });
    }
    catch (error) {
        next(error);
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
export const adjustInventory = async (req, res, next) => {
    try {
        const productId = getParam(req.params.productId, "Product ID");
        const type = req.body?.type;
        const rawQuantity = req.body?.quantity;
        const rawNotes = req.body?.notes;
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
        next(error);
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
export const updateInventoryMinStock = async (req, res, next) => {
    try {
        const productId = getParam(req.params.productId, "Product ID");
        const minStock = getDecimal(req.body?.minStock, "Minimum stock", true);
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
        next(error);
    }
};
