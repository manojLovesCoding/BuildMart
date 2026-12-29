import { Prisma, PurchaseStatus, StockMovementType, } from "../../generated/prisma/client.js";
import { randomUUID } from "node:crypto";
import prisma from "../config/prisma.js";
class AdminPurchaseError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "AdminPurchaseError";
        this.statusCode = statusCode;
    }
}
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_PAGE = 100000;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
const getParam = (value, fieldName) => {
    if (typeof value !== "string" || !value.trim()) {
        throw new AdminPurchaseError(`${fieldName} is required.`);
    }
    return value.trim();
};
const getQueryString = (value, fieldName, fallback = "") => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value !== "string") {
        throw new AdminPurchaseError(`Invalid ${fieldName} parameter.`);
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
        throw new AdminPurchaseError(`Page must be an integer between 1 and ${MAX_PAGE}.`);
    }
    if (!/^\d+$/.test(rawLimit || String(DEFAULT_LIMIT)) ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > MAX_LIMIT) {
        throw new AdminPurchaseError(`Limit must be an integer between 1 and ${MAX_LIMIT}.`);
    }
    return { page, limit };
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
const getDecimal = (value, fieldName, decimalPlaces, allowZero = false) => {
    if ((typeof value !== "number" && typeof value !== "string") ||
        (typeof value === "string" && value.trim().length === 0)) {
        throw new AdminPurchaseError(`${fieldName} must be a valid number.`);
    }
    let parsed;
    try {
        parsed = new Prisma.Decimal(value);
    }
    catch {
        throw new AdminPurchaseError(`${fieldName} must be a valid number.`);
    }
    if (!parsed.isFinite()) {
        throw new AdminPurchaseError(`${fieldName} must be a valid number.`);
    }
    if (allowZero ? parsed.isNegative() : !parsed.isPositive()) {
        throw new AdminPurchaseError(allowZero
            ? `${fieldName} cannot be negative.`
            : `${fieldName} must be greater than zero.`);
    }
    if (parsed.decimalPlaces() > decimalPlaces) {
        throw new AdminPurchaseError(`${fieldName} cannot have more than ${decimalPlaces} decimal places.`);
    }
    return parsed;
};
const getOptionalNotes = (value) => {
    if (value === undefined)
        return undefined;
    if (value === null)
        return null;
    if (typeof value !== "string") {
        throw new AdminPurchaseError("Notes must be a string.");
    }
    const notes = value.trim();
    if (notes.length > 1000) {
        throw new AdminPurchaseError("Notes cannot exceed 1000 characters.");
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
        throw new AdminPurchaseError("Purchase item total exceeds the allowed amount.");
    }
    return total;
};
const calculatePurchaseTotal = (items) => {
    const total = items.reduce((sum, item) => sum.plus(item.totalPrice), new Prisma.Decimal(0));
    const maximum = new Prisma.Decimal("9999999999.99");
    if (total.greaterThan(maximum)) {
        throw new AdminPurchaseError("Purchase total exceeds the allowed amount.");
    }
    return total.toDecimalPlaces(2);
};
const parsePurchaseItems = async (tx, rawItems) => {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
        throw new AdminPurchaseError("A purchase must contain at least one product.");
    }
    if (rawItems.length > 100) {
        throw new AdminPurchaseError("A purchase cannot contain more than 100 products.");
    }
    const parsedItems = rawItems.map((rawItem, index) => {
        if (typeof rawItem !== "object" ||
            rawItem === null ||
            Array.isArray(rawItem)) {
            throw new AdminPurchaseError(`Purchase item ${index + 1} is invalid.`);
        }
        const item = rawItem;
        if (typeof item.productId !== "string" || !item.productId.trim()) {
            throw new AdminPurchaseError(`Product ID is required for purchase item ${index + 1}.`);
        }
        return {
            productId: item.productId.trim(),
            quantity: getDecimal(item.quantity, `Quantity for item ${index + 1}`, 3),
            unitPrice: getDecimal(item.unitPrice, `Unit price for item ${index + 1}`, 2, true),
        };
    });
    const productIds = parsedItems.map((item) => item.productId);
    if (new Set(productIds).size !== productIds.length) {
        throw new AdminPurchaseError("Duplicate products are not allowed in the same purchase.");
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
        throw new AdminPurchaseError("One or more selected products do not exist or are inactive.", 404);
    }
    return parsedItems.map((item) => ({
        ...item,
        totalPrice: calculateLineTotal(item.quantity, item.unitPrice),
    }));
};
const handleError = (res, error, next, fallbackMessage) => {
    if (error instanceof AdminPurchaseError) {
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
    next(error);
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
 * GET /api/admin/purchases
 */
export const getAdminPurchases = async (req, res, next) => {
    try {
        const search = getQueryString(req.query.search, "search");
        if (search.length > MAX_SEARCH_LENGTH) {
            throw new AdminPurchaseError(`Search cannot exceed ${MAX_SEARCH_LENGTH} characters.`);
        }
        const statusValue = getQueryString(req.query.status, "status", "ALL").toUpperCase();
        const sortValue = getQueryString(req.query.sort, "sort", "NEWEST").toUpperCase();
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
        if (!validStatuses.includes(statusValue)) {
            throw new AdminPurchaseError("Invalid purchase status filter.");
        }
        if (!validSorts.includes(sortValue)) {
            throw new AdminPurchaseError("Invalid purchase sort option.");
        }
        const status = statusValue;
        const sort = sortValue;
        const { page: requestedPage, limit } = getPagination(req);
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
            ? [{ createdAt: "asc" }, { id: "asc" }]
            : sort === "AMOUNT_ASC"
                ? [{ totalAmount: "asc" }, { createdAt: "desc" }, { id: "desc" }]
                : sort === "AMOUNT_DESC"
                    ? [{ totalAmount: "desc" }, { createdAt: "desc" }, { id: "desc" }]
                    : sort === "PURCHASE_NUMBER_ASC"
                        ? [{ purchaseNumber: "asc" }, { id: "asc" }]
                        : sort === "PURCHASE_NUMBER_DESC"
                            ? [{ purchaseNumber: "desc" }, { id: "desc" }]
                            : [{ createdAt: "desc" }, { id: "desc" }];
        const total = await prisma.purchase.count({ where });
        const pagination = getPageDetails(total, requestedPage, limit);
        const purchases = await prisma.purchase.findMany({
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
            skip: pagination.skip,
            take: limit,
        });
        res.status(200).json({
            success: true,
            purchases: purchases.map((purchase) => ({
                ...purchase,
                totalItems: purchase._count.items,
            })),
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
        handleError(res, error, next, "Unable to fetch purchases.");
    }
};
/**
 * GET /api/admin/purchases/:id
 */
export const getAdminPurchaseById = async (req, res, next) => {
    try {
        const id = getParam(req.params.id, "Purchase ID");
        const purchase = await prisma.purchase.findUnique({
            where: { id },
            include: purchaseInclude,
        });
        if (!purchase) {
            throw new AdminPurchaseError("Purchase not found.", 404);
        }
        res.status(200).json({
            success: true,
            purchase,
        });
    }
    catch (error) {
        handleError(res, error, next, "Unable to fetch purchase details.");
    }
};
/**
 * POST /api/admin/purchases
 *
 * Creates a DRAFT purchase.
 */
export const createAdminPurchase = async (req, res, next) => {
    try {
        const body = req.body;
        if (typeof body?.supplierId !== "string" || !body.supplierId.trim()) {
            throw new AdminPurchaseError("Supplier is required.");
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
                throw new AdminPurchaseError("Supplier not found.", 404);
            }
            if (!supplier.isActive) {
                throw new AdminPurchaseError("Inactive suppliers cannot be selected for new purchases.", 409);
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
        handleError(res, error, next, "Unable to create purchase.");
    }
};
/**
 * PATCH /api/admin/purchases/:id
 *
 * Updates a DRAFT purchase.
 * If items are supplied, all existing items are replaced.
 */
export const updateAdminPurchase = async (req, res, next) => {
    try {
        const id = getParam(req.params.id, "Purchase ID");
        const body = req.body;
        const hasSupplierId = body?.supplierId !== undefined;
        const hasItems = body?.items !== undefined;
        const hasNotes = body?.notes !== undefined;
        if (!hasSupplierId && !hasItems && !hasNotes) {
            throw new AdminPurchaseError("Provide at least one field to update.");
        }
        const purchase = await prisma.$transaction(async (tx) => {
            const lockedRows = await tx.$queryRaw `
          SELECT "id"
          FROM "Purchase"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
            if (lockedRows.length !== 1) {
                throw new AdminPurchaseError("Purchase not found.", 404);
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
                throw new AdminPurchaseError("Purchase not found.", 404);
            }
            if (existingPurchase.status !== PurchaseStatus.DRAFT) {
                throw new AdminPurchaseError("Only draft purchases can be edited.", 409);
            }
            let supplierId = existingPurchase.supplierId;
            if (hasSupplierId) {
                if (typeof body.supplierId !== "string" || !body.supplierId.trim()) {
                    throw new AdminPurchaseError("Supplier ID is invalid.");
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
                    throw new AdminPurchaseError("Supplier not found.", 404);
                }
                if (!supplier.isActive) {
                    throw new AdminPurchaseError("Inactive suppliers cannot be selected for purchases.", 409);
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
        handleError(res, error, next, "Unable to update purchase.");
    }
};
/**
 * PATCH /api/admin/purchases/:id/status
 *
 * Allowed transitions:
 * DRAFT -> ORDERED
 * DRAFT -> CANCELLED
 * ORDERED -> CANCELLED
 */
export const updateAdminPurchaseStatus = async (req, res, next) => {
    try {
        const id = getParam(req.params.id, "Purchase ID");
        const status = req.body?.status;
        if (status !== PurchaseStatus.ORDERED &&
            status !== PurchaseStatus.CANCELLED) {
            throw new AdminPurchaseError("Invalid status. Allowed values are ORDERED and CANCELLED.");
        }
        const purchase = await prisma.$transaction(async (tx) => {
            const lockedRows = await tx.$queryRaw `
          SELECT "id"
          FROM "Purchase"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
            if (lockedRows.length !== 1) {
                throw new AdminPurchaseError("Purchase not found.", 404);
            }
            const existingPurchase = await tx.purchase.findUnique({
                where: { id },
                select: {
                    id: true,
                    status: true,
                },
            });
            if (!existingPurchase) {
                throw new AdminPurchaseError("Purchase not found.", 404);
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
                throw new AdminPurchaseError(`Cannot change purchase status from ${existingPurchase.status} to ${status}.`, 409);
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
        handleError(res, error, next, "Unable to update purchase status.");
    }
};
/**
 * PATCH /api/admin/purchases/:id/receive
 *
 * Inventory updates, stock movements, and purchase status changes
 * are performed atomically in one database transaction.
 */
export const receiveAdminPurchase = async (req, res, next) => {
    try {
        const id = getParam(req.params.id, "Purchase ID");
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
                throw new AdminPurchaseError("Purchase not found.", 404);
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
                throw new AdminPurchaseError("Purchase not found.", 404);
            }
            if (existingPurchase.status === PurchaseStatus.RECEIVED) {
                throw new AdminPurchaseError("This purchase has already been received.", 409);
            }
            if (existingPurchase.status !== PurchaseStatus.ORDERED) {
                throw new AdminPurchaseError("Only ordered purchases can be received.", 409);
            }
            if (existingPurchase.items.length === 0) {
                throw new AdminPurchaseError("This purchase has no items to receive.");
            }
            // Process products in a consistent order to reduce deadlocks
            // when different purchases contain overlapping products.
            const sortedItems = [...existingPurchase.items].sort((a, b) => a.productId.localeCompare(b.productId));
            for (const item of sortedItems) {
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
                const lockedInventory = await tx.$queryRaw `
            SELECT "id"
            FROM "Inventory"
            WHERE "productId" = ${item.productId}
            FOR UPDATE
          `;
                if (lockedInventory.length !== 1) {
                    throw new AdminPurchaseError(`Unable to lock inventory for ${item.product.name}.`, 409);
                }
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
        handleError(res, error, next, "Unable to receive purchase.");
    }
};
