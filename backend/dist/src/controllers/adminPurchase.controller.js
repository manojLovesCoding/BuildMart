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
const MAX_PAGE = 100000;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
const MAX_PURCHASE_AMOUNT = new Prisma.Decimal("9999999999.99");
const getQueryString = (value) => typeof value === "string" ? value.trim() : "";
const getPagination = (req) => {
    const rawPage = req.query.page;
    const rawLimit = req.query.limit;
    const pageValue = rawPage === undefined ? 1 : Number(rawPage);
    const limitValue = rawLimit === undefined ? 10 : Number(rawLimit);
    if (!Number.isInteger(pageValue) || pageValue < 1 || pageValue > MAX_PAGE) {
        throw new AdminPurchaseError("Invalid page number.");
    }
    if (!Number.isInteger(limitValue) ||
        limitValue < 1 ||
        limitValue > MAX_LIMIT) {
        throw new AdminPurchaseError(`Limit must be between 1 and ${MAX_LIMIT}.`);
    }
    return {
        page: pageValue,
        limit: limitValue,
        skip: (pageValue - 1) * limitValue,
    };
};
const getPaginationResponse = (page, limit, total) => ({
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
});
const getPurchaseOrderBy = (sort) => {
    switch (sort) {
        case "OLDEST":
            return [{ createdAt: "asc" }, { id: "asc" }];
        case "AMOUNT_ASC":
            return [{ totalAmount: "asc" }, { id: "asc" }];
        case "AMOUNT_DESC":
            return [{ totalAmount: "desc" }, { id: "desc" }];
        case "PURCHASE_NUMBER_ASC":
            return [{ purchaseNumber: "asc" }, { id: "asc" }];
        case "PURCHASE_NUMBER_DESC":
            return [{ purchaseNumber: "desc" }, { id: "desc" }];
        case "NEWEST":
        default:
            return [{ createdAt: "desc" }, { id: "desc" }];
    }
};
const getDecimal = (value, fieldName, options = {}) => {
    const { allowZero = false, decimalPlaces = 2 } = options;
    if (typeof value !== "number" && typeof value !== "string") {
        throw new AdminPurchaseError(`${fieldName} must be a valid number.`);
    }
    const stringValue = String(value).trim();
    if (!stringValue) {
        throw new AdminPurchaseError(`${fieldName} is required.`);
    }
    let decimal;
    try {
        decimal = new Prisma.Decimal(stringValue);
    }
    catch {
        throw new AdminPurchaseError(`${fieldName} must be a valid number.`);
    }
    if (!decimal.isFinite()) {
        throw new AdminPurchaseError(`${fieldName} must be a valid number.`);
    }
    if (allowZero ? decimal.lt(0) : decimal.lte(0)) {
        throw new AdminPurchaseError(allowZero
            ? `${fieldName} cannot be negative.`
            : `${fieldName} must be greater than zero.`);
    }
    if (decimal.decimalPlaces() > decimalPlaces) {
        throw new AdminPurchaseError(`${fieldName} cannot have more than ${decimalPlaces} decimal places.`);
    }
    return decimal;
};
const getOptionalNotes = (value) => {
    if (value === undefined || value === null) {
        return null;
    }
    if (typeof value !== "string") {
        throw new AdminPurchaseError("Notes must be a valid string.");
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
    const randomPart = randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
    return `PO-${datePart}-${randomPart}`;
};
const parsePurchaseItems = async (items) => {
    if (!Array.isArray(items) || items.length === 0) {
        throw new AdminPurchaseError("At least one purchase item is required.");
    }
    if (items.length > 100) {
        throw new AdminPurchaseError("A purchase cannot contain more than 100 items.");
    }
    const parsedItems = [];
    const productIds = new Set();
    for (const item of items) {
        if (typeof item !== "object" || item === null || Array.isArray(item)) {
            throw new AdminPurchaseError("Invalid purchase item.");
        }
        const record = item;
        const productId = typeof record.productId === "string" ? record.productId.trim() : "";
        if (!productId) {
            throw new AdminPurchaseError("Every purchase item must have a valid product.");
        }
        if (productIds.has(productId)) {
            throw new AdminPurchaseError("A product cannot appear more than once in a purchase.");
        }
        productIds.add(productId);
        const quantity = getDecimal(record.quantity, "Quantity", {
            decimalPlaces: 3,
        });
        const unitPrice = getDecimal(record.unitPrice, "Unit price", {
            allowZero: true,
            decimalPlaces: 2,
        });
        const lineTotal = quantity.mul(unitPrice);
        if (!lineTotal.isFinite() || lineTotal.gt(MAX_PURCHASE_AMOUNT)) {
            throw new AdminPurchaseError("Purchase item total exceeds the allowed amount.");
        }
        parsedItems.push({
            productId,
            quantity,
            unitPrice,
        });
    }
    const products = await prisma.product.findMany({
        where: {
            id: {
                in: [...productIds],
            },
            isActive: true,
        },
        select: {
            id: true,
        },
    });
    if (products.length !== productIds.size) {
        throw new AdminPurchaseError("One or more selected products do not exist or are inactive.", 404);
    }
    return parsedItems;
};
const calculatePurchaseTotal = (items) => {
    const total = items.reduce((sum, item) => sum.add(item.quantity.mul(item.unitPrice)), new Prisma.Decimal(0));
    if (!total.isFinite() || total.gt(MAX_PURCHASE_AMOUNT)) {
        throw new AdminPurchaseError("Purchase total exceeds the allowed amount.");
    }
    return total;
};
const purchaseInclude = {
    supplier: {
        select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            gstNumber: true,
        },
    },
    items: {
        orderBy: [
            { product: { name: "asc" } },
            { productId: "asc" },
            { id: "asc" },
        ],
        include: {
            product: {
                select: {
                    id: true,
                    name: true,
                    sku: true,
                    unit: true,
                },
            },
        },
    },
};
const handleError = (res, error, next) => {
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
    next(error);
};
// GET /api/admin/purchases
export const getAdminPurchases = async (req, res, next) => {
    try {
        const { page, limit, skip } = getPagination(req);
        const search = getQueryString(req.query.search);
        if (search.length > MAX_SEARCH_LENGTH) {
            throw new AdminPurchaseError(`Search cannot exceed ${MAX_SEARCH_LENGTH} characters.`);
        }
        const statusValue = getQueryString(req.query.status);
        const sortValue = getQueryString(req.query.sort);
        const validStatuses = ["ALL", ...Object.values(PurchaseStatus)];
        if (statusValue && !validStatuses.includes(statusValue)) {
            throw new AdminPurchaseError("Invalid purchase status filter.");
        }
        const validSorts = [
            "NEWEST",
            "OLDEST",
            "AMOUNT_ASC",
            "AMOUNT_DESC",
            "PURCHASE_NUMBER_ASC",
            "PURCHASE_NUMBER_DESC",
        ];
        const sort = (sortValue || "NEWEST");
        if (!validSorts.includes(sort)) {
            throw new AdminPurchaseError("Invalid purchase sort option.");
        }
        const status = (statusValue || "ALL");
        const where = {};
        if (status !== "ALL") {
            where.status = status;
        }
        if (search) {
            where.OR = [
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
            ];
        }
        const [total, purchases] = await Promise.all([
            prisma.purchase.count({ where }),
            prisma.purchase.findMany({
                where,
                skip,
                take: limit,
                orderBy: getPurchaseOrderBy(sort),
                select: {
                    id: true,
                    purchaseNumber: true,
                    status: true,
                    totalAmount: true,
                    notes: true,
                    createdAt: true,
                    updatedAt: true,
                    supplier: {
                        select: {
                            id: true,
                            name: true,
                            phone: true,
                            email: true,
                        },
                    },
                    _count: {
                        select: {
                            items: true,
                        },
                    },
                },
            }),
        ]);
        res.status(200).json({
            success: true,
            data: {
                purchases: purchases.map((purchase) => ({
                    ...purchase,
                    totalItems: purchase._count.items,
                })),
                pagination: getPaginationResponse(page, limit, total),
            },
        });
    }
    catch (error) {
        handleError(res, error, next);
    }
};
// GET /api/admin/purchases/:id
export const getAdminPurchaseById = async (req, res, next) => {
    try {
        const id = getQueryString(req.params.id);
        if (!id) {
            throw new AdminPurchaseError("Invalid purchase ID.");
        }
        const purchase = await prisma.purchase.findUnique({
            where: { id },
            include: purchaseInclude,
        });
        if (!purchase) {
            throw new AdminPurchaseError("Purchase not found.", 404);
        }
        res.status(200).json({
            success: true,
            data: {
                purchase,
            },
        });
    }
    catch (error) {
        handleError(res, error, next);
    }
};
// POST /api/admin/purchases
export const createAdminPurchase = async (req, res, next) => {
    try {
        const body = req.body;
        const supplierId = typeof body.supplierId === "string" ? body.supplierId.trim() : "";
        if (!supplierId) {
            throw new AdminPurchaseError("A valid supplier is required.");
        }
        const notes = getOptionalNotes(body.notes);
        const purchase = await prisma.$transaction(async (tx) => {
            const supplier = await tx.supplier.findFirst({
                where: {
                    id: supplierId,
                    isActive: true,
                },
                select: {
                    id: true,
                },
            });
            if (!supplier) {
                throw new AdminPurchaseError("Supplier not found or inactive.", 404);
            }
            const items = await parsePurchaseItems(body.items);
            const totalAmount = calculatePurchaseTotal(items);
            return tx.purchase.create({
                data: {
                    purchaseNumber: generatePurchaseNumber(),
                    supplierId,
                    status: PurchaseStatus.DRAFT,
                    totalAmount,
                    notes,
                    items: {
                        create: items.map((item) => ({
                            productId: item.productId,
                            quantity: item.quantity,
                            unitPrice: item.unitPrice,
                            totalPrice: item.quantity.mul(item.unitPrice),
                        })),
                    },
                },
                include: purchaseInclude,
            });
        }, {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            maxWait: 10000,
            timeout: 20000,
        });
        res.status(201).json({
            success: true,
            message: "Purchase created successfully.",
            data: {
                purchase,
            },
        });
    }
    catch (error) {
        handleError(res, error, next);
    }
};
// PATCH /api/admin/purchases/:id
export const updateAdminPurchase = async (req, res, next) => {
    try {
        const id = getQueryString(req.params.id);
        if (!id) {
            throw new AdminPurchaseError("Invalid purchase ID.");
        }
        const body = req.body;
        const purchase = await prisma.$transaction(async (tx) => {
            await tx.$queryRaw `
          SELECT "id"
          FROM "Purchase"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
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
                throw new AdminPurchaseError("Only draft purchases can be updated.", 409);
            }
            const data = {};
            if (body.supplierId !== undefined) {
                const supplierId = typeof body.supplierId === "string" ? body.supplierId.trim() : "";
                if (!supplierId) {
                    throw new AdminPurchaseError("A valid supplier is required.");
                }
                const supplier = await tx.supplier.findFirst({
                    where: {
                        id: supplierId,
                        isActive: true,
                    },
                    select: {
                        id: true,
                    },
                });
                if (!supplier) {
                    throw new AdminPurchaseError("Supplier not found or inactive.", 404);
                }
                data.supplier = {
                    connect: {
                        id: supplierId,
                    },
                };
            }
            if (body.notes !== undefined) {
                data.notes = getOptionalNotes(body.notes);
            }
            if (body.items !== undefined) {
                const items = await parsePurchaseItems(body.items);
                data.totalAmount = calculatePurchaseTotal(items);
                return tx.purchase.update({
                    where: { id },
                    data: {
                        ...data,
                        items: {
                            deleteMany: {},
                            create: items.map((item) => ({
                                productId: item.productId,
                                quantity: item.quantity,
                                unitPrice: item.unitPrice,
                                totalPrice: item.quantity.mul(item.unitPrice),
                            })),
                        },
                    },
                    include: purchaseInclude,
                });
            }
            return tx.purchase.update({
                where: { id },
                data,
                include: purchaseInclude,
            });
        }, {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            maxWait: 10000,
            timeout: 20000,
        });
        res.status(200).json({
            success: true,
            message: "Purchase updated successfully.",
            data: {
                purchase,
            },
        });
    }
    catch (error) {
        handleError(res, error, next);
    }
};
// PATCH /api/admin/purchases/:id/status
export const updateAdminPurchaseStatus = async (req, res, next) => {
    try {
        const id = getQueryString(req.params.id);
        if (!id) {
            throw new AdminPurchaseError("Invalid purchase ID.");
        }
        const status = req.body?.status;
        if (typeof status !== "string" ||
            !Object.values(PurchaseStatus).includes(status)) {
            throw new AdminPurchaseError("Invalid purchase status.");
        }
        const updatedPurchase = await prisma.$transaction(async (tx) => {
            await tx.$queryRaw `
          SELECT "id"
          FROM "Purchase"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
            const purchase = await tx.purchase.findUnique({
                where: { id },
                select: {
                    id: true,
                    status: true,
                },
            });
            if (!purchase) {
                throw new AdminPurchaseError("Purchase not found.", 404);
            }
            const newStatus = status;
            const allowedTransitions = {
                DRAFT: [PurchaseStatus.ORDERED, PurchaseStatus.CANCELLED],
                ORDERED: [PurchaseStatus.CANCELLED],
                RECEIVED: [],
                CANCELLED: [],
            };
            if (!allowedTransitions[purchase.status].includes(newStatus)) {
                throw new AdminPurchaseError(`Cannot change purchase status from ${purchase.status} to ${newStatus}.`, 409);
            }
            return tx.purchase.update({
                where: { id },
                data: {
                    status: newStatus,
                },
                include: purchaseInclude,
            });
        }, {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            maxWait: 10000,
            timeout: 20000,
        });
        res.status(200).json({
            success: true,
            message: "Purchase status updated successfully.",
            data: {
                purchase: updatedPurchase,
            },
        });
    }
    catch (error) {
        handleError(res, error, next);
    }
};
// POST /api/admin/purchases/:id/receive
export const receiveAdminPurchase = async (req, res, next) => {
    try {
        const id = getQueryString(req.params.id);
        if (!id) {
            throw new AdminPurchaseError("Invalid purchase ID.");
        }
        const purchase = await prisma.$transaction(async (tx) => {
            await tx.$queryRaw `
          SELECT "id"
          FROM "Purchase"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
            const existingPurchase = await tx.purchase.findUnique({
                where: { id },
                include: {
                    items: {
                        orderBy: [{ productId: "asc" }, { id: "asc" }],
                        include: {
                            product: {
                                select: {
                                    id: true,
                                    name: true,
                                },
                            },
                        },
                    },
                },
            });
            if (!existingPurchase) {
                throw new AdminPurchaseError("Purchase not found.", 404);
            }
            if (existingPurchase.status !== PurchaseStatus.ORDERED) {
                throw new AdminPurchaseError("Only ordered purchases can be received.", 409);
            }
            if (existingPurchase.items.length === 0) {
                throw new AdminPurchaseError("Cannot receive a purchase without items.");
            }
            const sortedItems = [...existingPurchase.items].sort((a, b) => a.productId.localeCompare(b.productId));
            const productIds = sortedItems.map((item) => item.productId);
            await tx.inventory.createMany({
                data: sortedItems.map((item) => ({
                    productId: item.productId,
                    quantity: new Prisma.Decimal(0),
                    minStock: new Prisma.Decimal(0),
                })),
                skipDuplicates: true,
            });
            const lockedInventory = await tx.$queryRaw `
          SELECT "id", "productId"
          FROM "Inventory"
          WHERE "productId" IN (${Prisma.join(productIds)})
          ORDER BY "productId" ASC
          FOR UPDATE
        `;
            if (lockedInventory.length !== sortedItems.length) {
                throw new AdminPurchaseError("Unable to lock all inventory records for this purchase.", 409);
            }
            const inventoryByProductId = new Map(lockedInventory.map((inventory) => [
                inventory.productId,
                inventory.id,
            ]));
            for (const item of sortedItems) {
                const inventoryId = inventoryByProductId.get(item.productId);
                if (!inventoryId) {
                    throw new AdminPurchaseError(`Unable to locate inventory for ${item.product.name}.`, 409);
                }
                await tx.inventory.update({
                    where: {
                        id: inventoryId,
                    },
                    data: {
                        quantity: {
                            increment: item.quantity,
                        },
                    },
                });
            }
            await tx.stockMovement.createMany({
                data: sortedItems.map((item) => ({
                    productId: item.productId,
                    type: StockMovementType.PURCHASE,
                    quantity: item.quantity,
                    reference: existingPurchase.purchaseNumber,
                    notes: `Stock received from purchase ${existingPurchase.purchaseNumber}.`,
                })),
            });
            return tx.purchase.update({
                where: { id },
                data: {
                    status: PurchaseStatus.RECEIVED,
                },
                include: purchaseInclude,
            });
        }, {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            maxWait: 10000,
            timeout: 30000,
        });
        res.status(200).json({
            success: true,
            message: "Purchase received successfully.",
            data: {
                purchase,
            },
        });
    }
    catch (error) {
        handleError(res, error, next);
    }
};
