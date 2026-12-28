import { Prisma, PurchaseStatus, StockMovementType, } from "../../../generated/prisma/client.js";
import { randomUUID } from "node:crypto";
import prisma from "../../config/prisma.js";
class ManagerPurchaseError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "ManagerPurchaseError";
        this.statusCode = statusCode;
    }
}
const getParam = (value) => Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
const getQueryString = (value) => typeof value === "string" ? value.trim() : "";
const getPositiveInteger = (value, fallback, maximum) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
        return fallback;
    }
    return Math.min(parsed, maximum);
};
const getDecimal = (value, fieldName, decimalPlaces, allowZero = false) => {
    if ((typeof value !== "number" && typeof value !== "string") ||
        (typeof value === "string" && value.trim().length === 0)) {
        throw new ManagerPurchaseError(`${fieldName} must be a valid number.`);
    }
    let parsed;
    try {
        parsed = new Prisma.Decimal(value);
    }
    catch {
        throw new ManagerPurchaseError(`${fieldName} must be a valid number.`);
    }
    if (!parsed.isFinite()) {
        throw new ManagerPurchaseError(`${fieldName} must be a valid number.`);
    }
    if (allowZero ? parsed.isNegative() : !parsed.isPositive()) {
        throw new ManagerPurchaseError(allowZero
            ? `${fieldName} cannot be negative.`
            : `${fieldName} must be greater than zero.`);
    }
    if (parsed.decimalPlaces() > decimalPlaces) {
        throw new ManagerPurchaseError(`${fieldName} cannot have more than ${decimalPlaces} decimal places.`);
    }
    return parsed;
};
const getOptionalNotes = (value) => {
    if (value === undefined)
        return undefined;
    if (value === null)
        return null;
    if (typeof value !== "string") {
        throw new ManagerPurchaseError("Notes must be a string.");
    }
    const notes = value.trim();
    if (notes.length > 1000) {
        throw new ManagerPurchaseError("Notes cannot exceed 1000 characters.");
    }
    return notes || null;
};
const generatePurchaseNumber = () => {
    const date = new Date();
    const datePart = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
    ].join("");
    const uniquePart = randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
    return `PO-${datePart}-${uniquePart}`;
};
const calculateLineTotal = (quantity, unitPrice) => {
    const total = quantity.mul(unitPrice).toDecimalPlaces(2);
    const maximum = new Prisma.Decimal("9999999999.99");
    if (total.greaterThan(maximum)) {
        throw new ManagerPurchaseError("Purchase item total exceeds the allowed amount.");
    }
    return total;
};
const calculatePurchaseTotal = (items) => {
    const total = items.reduce((sum, item) => sum.plus(item.totalPrice), new Prisma.Decimal(0));
    const maximum = new Prisma.Decimal("9999999999.99");
    if (total.greaterThan(maximum)) {
        throw new ManagerPurchaseError("Purchase total exceeds the allowed amount.");
    }
    return total.toDecimalPlaces(2);
};
const parsePurchaseItems = async (tx, rawItems) => {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
        throw new ManagerPurchaseError("A purchase must contain at least one product.");
    }
    if (rawItems.length > 100) {
        throw new ManagerPurchaseError("A purchase cannot contain more than 100 products.");
    }
    const parsedItems = rawItems.map((rawItem, index) => {
        if (typeof rawItem !== "object" ||
            rawItem === null ||
            Array.isArray(rawItem)) {
            throw new ManagerPurchaseError(`Purchase item ${index + 1} is invalid.`);
        }
        const item = rawItem;
        if (typeof item.productId !== "string" || !item.productId.trim()) {
            throw new ManagerPurchaseError(`Product ID is required for purchase item ${index + 1}.`);
        }
        return {
            productId: item.productId.trim(),
            quantity: getDecimal(item.quantity, `Quantity for item ${index + 1}`, 3),
            unitPrice: getDecimal(item.unitPrice, `Unit price for item ${index + 1}`, 2, true),
        };
    });
    const productIds = parsedItems.map((item) => item.productId);
    if (new Set(productIds).size !== productIds.length) {
        throw new ManagerPurchaseError("Duplicate products are not allowed in the same purchase.");
    }
    const products = await tx.product.findMany({
        where: {
            id: {
                in: productIds,
            },
            isActive: true,
        },
        select: {
            id: true,
        },
    });
    const activeProductIds = new Set(products.map((product) => product.id));
    const missingProduct = productIds.find((productId) => !activeProductIds.has(productId));
    if (missingProduct) {
        throw new ManagerPurchaseError("One or more selected products do not exist or are inactive.", 404);
    }
    return parsedItems.map((item) => ({
        ...item,
        totalPrice: calculateLineTotal(item.quantity, item.unitPrice),
    }));
};
const handleError = (res, error, fallbackMessage) => {
    if (error instanceof ManagerPurchaseError) {
        res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
        return;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002") {
        res.status(409).json({
            success: false,
            message: "A purchase with this purchase number already exists.",
        });
        return;
    }
    console.error(fallbackMessage, error);
    res.status(500).json({
        success: false,
        message: fallbackMessage,
    });
};
const purchaseInclude = {
    supplier: {
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            address: true,
            gstNumber: true,
            isActive: true,
        },
    },
    items: {
        include: {
            product: {
                select: {
                    id: true,
                    name: true,
                    sku: true,
                    brand: true,
                    unit: true,
                    costPrice: true,
                    isActive: true,
                },
            },
        },
        orderBy: {
            product: {
                name: "asc",
            },
        },
    },
};
/**
 * GET /api/manager/purchases
 *
 * Query:
 * search
 * status = ALL | DRAFT | ORDERED | RECEIVED | CANCELLED
 * sort = NEWEST | OLDEST | AMOUNT_ASC | AMOUNT_DESC |
 *        PURCHASE_NUMBER_ASC | PURCHASE_NUMBER_DESC
 * page
 * limit
 */
export const getManagerPurchases = async (req, res) => {
    try {
        const search = getQueryString(req.query.search);
        const statusValue = getQueryString(req.query.status).toUpperCase();
        const sortValue = getQueryString(req.query.sort).toUpperCase();
        const validStatuses = [
            "ALL",
            PurchaseStatus.DRAFT,
            PurchaseStatus.ORDERED,
            PurchaseStatus.RECEIVED,
            PurchaseStatus.CANCELLED,
        ];
        const validSorts = [
            "NEWEST",
            "OLDEST",
            "AMOUNT_ASC",
            "AMOUNT_DESC",
            "PURCHASE_NUMBER_ASC",
            "PURCHASE_NUMBER_DESC",
        ];
        const status = statusValue === "" ? "ALL" : statusValue;
        const sort = sortValue === "" ? "NEWEST" : sortValue;
        if (!validStatuses.includes(status)) {
            throw new ManagerPurchaseError("Invalid purchase status filter.");
        }
        if (!validSorts.includes(sort)) {
            throw new ManagerPurchaseError("Invalid purchase sort option.");
        }
        const page = getPositiveInteger(req.query.page, 1, 1000000);
        const limit = getPositiveInteger(req.query.limit, 10, 100);
        const skip = (page - 1) * limit;
        const where = {
            ...(status !== "ALL" ? { status } : {}),
            ...(search
                ? {
                    OR: [
                        {
                            purchaseNumber: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                        {
                            supplier: {
                                name: {
                                    contains: search,
                                    mode: "insensitive",
                                },
                            },
                        },
                    ],
                }
                : {}),
        };
        const orderBy = sort === "OLDEST"
            ? [{ createdAt: "asc" }]
            : sort === "AMOUNT_ASC"
                ? [{ totalAmount: "asc" }, { createdAt: "desc" }]
                : sort === "AMOUNT_DESC"
                    ? [{ totalAmount: "desc" }, { createdAt: "desc" }]
                    : sort === "PURCHASE_NUMBER_ASC"
                        ? [{ purchaseNumber: "asc" }]
                        : sort === "PURCHASE_NUMBER_DESC"
                            ? [{ purchaseNumber: "desc" }]
                            : [{ createdAt: "desc" }];
        const [purchases, total] = await Promise.all([
            prisma.purchase.findMany({
                where,
                include: {
                    supplier: {
                        select: {
                            id: true,
                            name: true,
                            phone: true,
                        },
                    },
                    _count: {
                        select: {
                            items: true,
                        },
                    },
                },
                orderBy,
                skip,
                take: limit,
            }),
            prisma.purchase.count({ where }),
        ]);
        res.status(200).json({
            success: true,
            purchases: purchases.map((purchase) => ({
                ...purchase,
                totalItems: purchase._count.items,
            })),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
    catch (error) {
        handleError(res, error, "Unable to fetch purchases.");
    }
};
/**
 * GET /api/manager/purchases/:id
 *
 * Get complete purchase details.
 */
export const getManagerPurchaseById = async (req, res) => {
    try {
        const id = getParam(req.params.id);
        if (!id) {
            throw new ManagerPurchaseError("Purchase ID is required.");
        }
        const purchase = await prisma.purchase.findUnique({
            where: { id },
            include: purchaseInclude,
        });
        if (!purchase) {
            throw new ManagerPurchaseError("Purchase not found.", 404);
        }
        res.status(200).json({
            success: true,
            purchase,
        });
    }
    catch (error) {
        handleError(res, error, "Unable to fetch purchase details.");
    }
};
/**
 * POST /api/manager/purchases
 *
 * Body:
 * {
 *   "supplierId": "...",
 *   "notes": "...",
 *   "items": [
 *     {
 *       "productId": "...",
 *       "quantity": 10,
 *       "unitPrice": 100
 *     }
 *   ]
 * }
 *
 * Creates a DRAFT purchase.
 */
export const createManagerPurchase = async (req, res) => {
    try {
        const body = req.body;
        if (typeof body.supplierId !== "string" || !body.supplierId.trim()) {
            throw new ManagerPurchaseError("Supplier is required.");
        }
        const supplierId = body.supplierId.trim();
        const notes = getOptionalNotes(body.notes);
        const purchase = await prisma.$transaction(async (tx) => {
            const supplier = await tx.supplier.findUnique({
                where: {
                    id: supplierId,
                },
                select: {
                    id: true,
                    isActive: true,
                },
            });
            if (!supplier) {
                throw new ManagerPurchaseError("Supplier not found.", 404);
            }
            if (!supplier.isActive) {
                throw new ManagerPurchaseError("Inactive suppliers cannot be selected for new purchases.", 409);
            }
            const items = await parsePurchaseItems(tx, body.items);
            const totalAmount = calculatePurchaseTotal(items);
            return tx.purchase.create({
                data: {
                    purchaseNumber: generatePurchaseNumber(),
                    supplierId,
                    status: PurchaseStatus.DRAFT,
                    totalAmount,
                    notes: notes ?? null,
                    items: {
                        create: items.map((item) => ({
                            productId: item.productId,
                            quantity: item.quantity,
                            unitPrice: item.unitPrice,
                            totalPrice: item.totalPrice,
                        })),
                    },
                },
                include: purchaseInclude,
            });
        }, {
            maxWait: 10000,
            timeout: 20000,
            isolationLevel: "ReadCommitted",
        });
        res.status(201).json({
            success: true,
            message: "Draft purchase created successfully.",
            purchase,
        });
    }
    catch (error) {
        handleError(res, error, "Unable to create purchase.");
    }
};
/**
 * PATCH /api/manager/purchases/:id
 *
 * Updates a DRAFT purchase.
 * If items are supplied, all existing items are replaced.
 */
export const updateManagerPurchase = async (req, res) => {
    try {
        const id = getParam(req.params.id);
        const body = req.body;
        if (!id) {
            throw new ManagerPurchaseError("Purchase ID is required.");
        }
        const hasSupplierId = body.supplierId !== undefined;
        const hasItems = body.items !== undefined;
        const hasNotes = body.notes !== undefined;
        if (!hasSupplierId && !hasItems && !hasNotes) {
            throw new ManagerPurchaseError("Provide at least one field to update.");
        }
        const purchase = await prisma.$transaction(async (tx) => {
            const lockedRows = await tx.$queryRaw `
          SELECT "id"
          FROM "Purchase"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
            if (lockedRows.length !== 1) {
                throw new ManagerPurchaseError("Purchase not found.", 404);
            }
            const existingPurchase = await tx.purchase.findUnique({
                where: { id },
                select: {
                    id: true,
                    status: true,
                    supplierId: true,
                },
            });
            if (!existingPurchase) {
                throw new ManagerPurchaseError("Purchase not found.", 404);
            }
            if (existingPurchase.status !== PurchaseStatus.DRAFT) {
                throw new ManagerPurchaseError("Only draft purchases can be edited.", 409);
            }
            let supplierId = existingPurchase.supplierId;
            if (hasSupplierId) {
                if (typeof body.supplierId !== "string" || !body.supplierId.trim()) {
                    throw new ManagerPurchaseError("Supplier ID is invalid.");
                }
                supplierId = body.supplierId.trim();
                const supplier = await tx.supplier.findUnique({
                    where: { id: supplierId },
                    select: {
                        id: true,
                        isActive: true,
                    },
                });
                if (!supplier) {
                    throw new ManagerPurchaseError("Supplier not found.", 404);
                }
                if (!supplier.isActive) {
                    throw new ManagerPurchaseError("Inactive suppliers cannot be selected for purchases.", 409);
                }
            }
            const notes = hasNotes ? getOptionalNotes(body.notes) : undefined;
            let items;
            let totalAmount;
            if (hasItems) {
                items = await parsePurchaseItems(tx, body.items);
                totalAmount = calculatePurchaseTotal(items);
            }
            await tx.purchase.update({
                where: { id },
                data: {
                    ...(hasSupplierId ? { supplierId } : {}),
                    ...(hasNotes ? { notes: notes ?? null } : {}),
                    ...(totalAmount ? { totalAmount } : {}),
                    ...(items
                        ? {
                            items: {
                                deleteMany: {},
                                create: items.map((item) => ({
                                    productId: item.productId,
                                    quantity: item.quantity,
                                    unitPrice: item.unitPrice,
                                    totalPrice: item.totalPrice,
                                })),
                            },
                        }
                        : {}),
                },
            });
            return tx.purchase.findUniqueOrThrow({
                where: { id },
                include: purchaseInclude,
            });
        }, {
            maxWait: 10000,
            timeout: 20000,
            isolationLevel: "ReadCommitted",
        });
        res.status(200).json({
            success: true,
            message: "Draft purchase updated successfully.",
            purchase,
        });
    }
    catch (error) {
        handleError(res, error, "Unable to update purchase.");
    }
};
/**
 * PATCH /api/manager/purchases/:id/status
 *
 * Allowed transitions:
 * DRAFT -> ORDERED
 * DRAFT -> CANCELLED
 * ORDERED -> CANCELLED
 *
 * Receiving will be implemented in the next stage.
 */
export const updateManagerPurchaseStatus = async (req, res) => {
    try {
        const id = getParam(req.params.id);
        const { status } = req.body;
        if (!id) {
            throw new ManagerPurchaseError("Purchase ID is required.");
        }
        if (status !== PurchaseStatus.ORDERED &&
            status !== PurchaseStatus.CANCELLED) {
            throw new ManagerPurchaseError("Invalid status. Allowed values are ORDERED and CANCELLED.");
        }
        const purchase = await prisma.$transaction(async (tx) => {
            const lockedRows = await tx.$queryRaw `
          SELECT "id"
          FROM "Purchase"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
            if (lockedRows.length !== 1) {
                throw new ManagerPurchaseError("Purchase not found.", 404);
            }
            const existingPurchase = await tx.purchase.findUnique({
                where: { id },
                select: {
                    id: true,
                    status: true,
                },
            });
            if (!existingPurchase) {
                throw new ManagerPurchaseError("Purchase not found.", 404);
            }
            const allowedTransitions = {
                [PurchaseStatus.DRAFT]: [
                    PurchaseStatus.ORDERED,
                    PurchaseStatus.CANCELLED,
                ],
                [PurchaseStatus.ORDERED]: [PurchaseStatus.CANCELLED],
            };
            const allowedStatuses = allowedTransitions[existingPurchase.status] ?? [];
            if (!allowedStatuses.includes(status)) {
                throw new ManagerPurchaseError(`Cannot change purchase status from ${existingPurchase.status} to ${status}.`, 409);
            }
            await tx.purchase.update({
                where: { id },
                data: { status },
            });
            return tx.purchase.findUniqueOrThrow({
                where: { id },
                include: purchaseInclude,
            });
        }, {
            maxWait: 10000,
            timeout: 15000,
            isolationLevel: "ReadCommitted",
        });
        res.status(200).json({
            success: true,
            message: status === PurchaseStatus.ORDERED
                ? "Purchase marked as ordered successfully."
                : "Purchase cancelled successfully.",
            purchase,
        });
    }
    catch (error) {
        handleError(res, error, "Unable to update purchase status.");
    }
};
/**
 * PATCH /api/manager/purchases/:id/receive
 *
 * Receives an ORDERED purchase.
 *
 * Inventory updates, stock movements, and purchase status changes
 * are performed atomically in one database transaction.
 */
export const receiveManagerPurchase = async (req, res) => {
    try {
        const id = getParam(req.params.id);
        if (!id) {
            throw new ManagerPurchaseError("Purchase ID is required.");
        }
        const purchase = await prisma.$transaction(async (tx) => {
            // Lock the purchase so concurrent receiving requests cannot
            // process the same purchase simultaneously.
            const lockedPurchases = await tx.$queryRaw `
          SELECT "id"
          FROM "Purchase"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
            if (lockedPurchases.length !== 1) {
                throw new ManagerPurchaseError("Purchase not found.", 404);
            }
            const existingPurchase = await tx.purchase.findUnique({
                where: { id },
                include: {
                    items: {
                        include: {
                            product: {
                                select: {
                                    id: true,
                                    name: true,
                                    sku: true,
                                },
                            },
                        },
                    },
                },
            });
            if (!existingPurchase) {
                throw new ManagerPurchaseError("Purchase not found.", 404);
            }
            if (existingPurchase.status === PurchaseStatus.RECEIVED) {
                throw new ManagerPurchaseError("This purchase has already been received.", 409);
            }
            if (existingPurchase.status !== PurchaseStatus.ORDERED) {
                throw new ManagerPurchaseError("Only ordered purchases can be received.", 409);
            }
            if (existingPurchase.items.length === 0) {
                throw new ManagerPurchaseError("This purchase has no items to receive.", 400);
            }
            // Lock inventory records in a consistent order to reduce
            // the possibility of deadlocks when different purchases
            // contain overlapping products.
            const sortedItems = [...existingPurchase.items].sort((a, b) => a.productId.localeCompare(b.productId));
            for (const item of sortedItems) {
                // Create an inventory record if one does not exist.
                await tx.inventory.upsert({
                    where: {
                        productId: item.productId,
                    },
                    create: {
                        productId: item.productId,
                        quantity: new Prisma.Decimal(0),
                        minStock: new Prisma.Decimal(0),
                    },
                    update: {},
                });
                // Explicitly lock the inventory row before increasing stock.
                const lockedInventory = await tx.$queryRaw `
            SELECT "id"
            FROM "Inventory"
            WHERE "productId" = ${item.productId}
            FOR UPDATE
          `;
                if (lockedInventory.length !== 1) {
                    throw new ManagerPurchaseError(`Unable to lock inventory for ${item.product.name}.`, 409);
                }
                // Increase available stock.
                await tx.inventory.update({
                    where: {
                        id: lockedInventory[0].id,
                    },
                    data: {
                        quantity: {
                            increment: item.quantity,
                        },
                    },
                });
                // Record the received quantity in stock history.
                await tx.stockMovement.create({
                    data: {
                        productId: item.productId,
                        type: StockMovementType.PURCHASE,
                        quantity: item.quantity,
                        reference: existingPurchase.purchaseNumber,
                        notes: `Stock received from purchase ${existingPurchase.purchaseNumber}.`,
                    },
                });
            }
            // Mark the purchase received only after all stock operations
            // have succeeded. Any error rolls back the entire transaction.
            await tx.purchase.update({
                where: {
                    id,
                },
                data: {
                    status: PurchaseStatus.RECEIVED,
                },
            });
            return tx.purchase.findUniqueOrThrow({
                where: {
                    id,
                },
                include: purchaseInclude,
            });
        }, {
            maxWait: 10000,
            timeout: 30000,
            isolationLevel: "ReadCommitted",
        });
        res.status(200).json({
            success: true,
            message: "Purchase received and inventory updated successfully.",
            purchase,
        });
    }
    catch (error) {
        handleError(res, error, "Unable to receive purchase.");
    }
};
