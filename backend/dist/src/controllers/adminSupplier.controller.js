import prisma from "../config/prisma.js";
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_PAGE = 100000;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
class SupplierError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "SupplierError";
        this.statusCode = statusCode;
    }
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function getBody(value) {
    if (!isRecord(value)) {
        throw new SupplierError("A valid request body is required.");
    }
    return value;
}
function getQueryString(value, fieldName, maxLength = MAX_SEARCH_LENGTH) {
    if (value === undefined)
        return "";
    if (typeof value !== "string") {
        throw new SupplierError(`${fieldName} must be a single string value.`);
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
        throw new SupplierError(`${fieldName} cannot exceed ${maxLength} characters.`);
    }
    return trimmed;
}
function getParam(value, fieldName) {
    if (typeof value !== "string" || !value.trim()) {
        throw new SupplierError(`Invalid ${fieldName}.`);
    }
    return value.trim();
}
function getPagination(query) {
    const parseInteger = (value, fieldName, defaultValue, maximum) => {
        if (value === undefined)
            return defaultValue;
        if (typeof value !== "string" || !/^\d+$/.test(value.trim())) {
            throw new SupplierError(`${fieldName} must be a positive integer.`);
        }
        const parsed = Number(value);
        if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
            throw new SupplierError(`${fieldName} must be between 1 and ${maximum}.`);
        }
        return parsed;
    };
    const page = parseInteger(query.page, "Page", DEFAULT_PAGE, MAX_PAGE);
    const limit = parseInteger(query.limit, "Limit", DEFAULT_LIMIT, MAX_LIMIT);
    const skip = (page - 1) * limit;
    if (!Number.isSafeInteger(skip)) {
        throw new SupplierError("Invalid pagination range.");
    }
    return { page, limit };
}
function getPageDetails(requestedPage, limit, total) {
    const totalPages = Math.ceil(total / limit);
    const page = Math.min(requestedPage, Math.max(totalPages, 1));
    return {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
    };
}
function parseOptionalText(value, fieldName, maxLength) {
    if (value === undefined)
        return undefined;
    if (value === null)
        return null;
    if (typeof value !== "string") {
        throw new SupplierError(`${fieldName} must be a string.`);
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
        throw new SupplierError(`${fieldName} cannot exceed ${maxLength} characters.`);
    }
    return trimmed || null;
}
function normalizeEmail(value) {
    return value.trim().toLowerCase();
}
function normalizeGstNumber(value) {
    return value.trim().toUpperCase().replace(/\s+/g, "");
}
function validateEmail(email) {
    if (!email)
        return;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        throw new SupplierError("Please provide a valid email address.");
    }
}
function validatePhone(phone) {
    if (!phone) {
        throw new SupplierError("Supplier phone number is required.");
    }
    if (phone.length < 7 || phone.length > 20) {
        throw new SupplierError("Phone number must contain between 7 and 20 characters.");
    }
}
function validateGstNumber(gstNumber) {
    if (gstNumber && !/^[0-9A-Z]{15}$/.test(gstNumber)) {
        throw new SupplierError("GST number must contain exactly 15 alphanumeric characters.");
    }
}
async function validateUniqueSupplierFields(email, gstNumber, excludeId) {
    const baseWhere = excludeId ? { id: { not: excludeId } } : {};
    const [existingEmail, existingGstNumber] = await Promise.all([
        email
            ? prisma.supplier.findFirst({
                where: {
                    ...baseWhere,
                    email: {
                        equals: email,
                        mode: "insensitive",
                    },
                },
                select: { id: true },
            })
            : Promise.resolve(null),
        gstNumber
            ? prisma.supplier.findFirst({
                where: {
                    ...baseWhere,
                    gstNumber: {
                        equals: gstNumber,
                        mode: "insensitive",
                    },
                },
                select: { id: true },
            })
            : Promise.resolve(null),
    ]);
    if (existingEmail) {
        throw new SupplierError("A supplier with this email address already exists.", 409);
    }
    if (existingGstNumber) {
        throw new SupplierError("A supplier with this GST number already exists.", 409);
    }
}
function handleSupplierError(error, res, next) {
    if (error instanceof SupplierError) {
        res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
        return;
    }
    if (isRecord(error) && error.code === "P2002") {
        res.status(409).json({
            success: false,
            message: "A supplier with these details already exists.",
        });
        return;
    }
    next(error);
}
const supplierListSelect = {
    id: true,
    name: true,
    phone: true,
    email: true,
    address: true,
    gstNumber: true,
    isActive: true,
    createdAt: true,
    _count: {
        select: {
            purchases: true,
        },
    },
};
/**
 * GET /api/admin/suppliers
 * List suppliers with search, filters, sorting and pagination.
 */
export const getAdminSuppliers = async (req, res, next) => {
    try {
        const search = getQueryString(req.query.search, "Search");
        const statusValue = getQueryString(req.query.status, "Status", 20).toUpperCase();
        const sortValue = getQueryString(req.query.sort, "Sort", 30).toUpperCase();
        const status = statusValue === "" ? "ALL" : statusValue;
        const sort = sortValue === "" ? "NEWEST" : sortValue;
        if (!["ALL", "ACTIVE", "INACTIVE"].includes(status)) {
            throw new SupplierError("Invalid supplier status filter.");
        }
        if (!["NAME_ASC", "NAME_DESC", "NEWEST", "OLDEST", "PURCHASE_COUNT"].includes(sort)) {
            throw new SupplierError("Invalid supplier sort option.");
        }
        const { page: requestedPage, limit } = getPagination(req.query);
        const where = {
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
                        {
                            gstNumber: {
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
        const orderBy = sort === "NAME_ASC"
            ? [
                { name: "asc" },
                { createdAt: "desc" },
                { id: "asc" },
            ]
            : sort === "NAME_DESC"
                ? [
                    { name: "desc" },
                    { createdAt: "desc" },
                    { id: "asc" },
                ]
                : sort === "OLDEST"
                    ? [{ createdAt: "asc" }, { id: "asc" }]
                    : sort === "PURCHASE_COUNT"
                        ? [
                            { purchases: { _count: "desc" } },
                            { name: "asc" },
                            { id: "asc" },
                        ]
                        : [{ createdAt: "desc" }, { id: "desc" }];
        const total = await prisma.supplier.count({ where });
        const pagination = getPageDetails(requestedPage, limit, total);
        const suppliers = await prisma.supplier.findMany({
            where,
            select: supplierListSelect,
            orderBy,
            skip: (pagination.page - 1) * limit,
            take: limit,
        });
        return res.status(200).json({
            success: true,
            suppliers: suppliers.map((supplier) => ({
                ...supplier,
                totalPurchases: supplier._count.purchases,
            })),
            pagination,
        });
    }
    catch (error) {
        handleSupplierError(error, res, next);
    }
};
/**
 * GET /api/admin/suppliers/:id
 * Get supplier details and recent purchase history.
 */
export const getAdminSupplierById = async (req, res, next) => {
    try {
        const id = getParam(req.params.id, "supplier ID");
        const supplier = await prisma.supplier.findUnique({
            where: { id },
            select: {
                id: true,
                name: true,
                phone: true,
                email: true,
                address: true,
                gstNumber: true,
                isActive: true,
                createdAt: true,
                _count: {
                    select: {
                        purchases: true,
                    },
                },
                purchases: {
                    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                    take: 5,
                    select: {
                        id: true,
                        purchaseNumber: true,
                        status: true,
                        totalAmount: true,
                        createdAt: true,
                    },
                },
            },
        });
        if (!supplier) {
            return res.status(404).json({
                success: false,
                message: "Supplier not found.",
            });
        }
        return res.status(200).json({
            success: true,
            supplier: {
                ...supplier,
                totalPurchases: supplier._count.purchases,
                recentPurchases: supplier.purchases,
            },
        });
    }
    catch (error) {
        handleSupplierError(error, res, next);
    }
};
/**
 * POST /api/admin/suppliers
 * Create a supplier.
 */
export const createAdminSupplier = async (req, res, next) => {
    try {
        const body = getBody(req.body);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const phone = typeof body.phone === "string" ? body.phone.trim() : "";
        if (!name) {
            throw new SupplierError("Supplier name is required.");
        }
        if (name.length > 150) {
            throw new SupplierError("Supplier name cannot exceed 150 characters.");
        }
        validatePhone(phone);
        const emailValue = parseOptionalText(body.email, "Email", 254);
        const email = emailValue ? normalizeEmail(emailValue) : null;
        validateEmail(email);
        const address = parseOptionalText(body.address, "Address", 1000);
        const gstValue = parseOptionalText(body.gstNumber, "GST number", 15);
        const gstNumber = gstValue ? normalizeGstNumber(gstValue) : null;
        validateGstNumber(gstNumber);
        if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
            throw new SupplierError("isActive must be a boolean.");
        }
        await validateUniqueSupplierFields(email, gstNumber);
        const supplier = await prisma.supplier.create({
            data: {
                name,
                phone,
                email,
                address: address ?? null,
                gstNumber,
                isActive: typeof body.isActive === "boolean" ? body.isActive : true,
            },
        });
        return res.status(201).json({
            success: true,
            message: "Supplier created successfully.",
            supplier,
        });
    }
    catch (error) {
        handleSupplierError(error, res, next);
    }
};
/**
 * PATCH /api/admin/suppliers/:id
 * Update supplier details.
 */
export const updateAdminSupplier = async (req, res, next) => {
    try {
        const id = getParam(req.params.id, "supplier ID");
        const body = getBody(req.body);
        const existingSupplier = await prisma.supplier.findUnique({
            where: { id },
            select: {
                id: true,
                email: true,
                gstNumber: true,
            },
        });
        if (!existingSupplier) {
            return res.status(404).json({
                success: false,
                message: "Supplier not found.",
            });
        }
        const data = {};
        if (body.name !== undefined) {
            if (typeof body.name !== "string" || !body.name.trim()) {
                throw new SupplierError("Supplier name must be a non-empty string.");
            }
            const name = body.name.trim();
            if (name.length > 150) {
                throw new SupplierError("Supplier name cannot exceed 150 characters.");
            }
            data.name = name;
        }
        if (body.phone !== undefined) {
            if (typeof body.phone !== "string") {
                throw new SupplierError("Phone number must be a string.");
            }
            const phone = body.phone.trim();
            validatePhone(phone);
            data.phone = phone;
        }
        if (body.email !== undefined) {
            const emailValue = parseOptionalText(body.email, "Email", 254);
            const email = emailValue ? normalizeEmail(emailValue) : null;
            validateEmail(email);
            data.email = email;
        }
        if (body.address !== undefined) {
            data.address = parseOptionalText(body.address, "Address", 1000) ?? null;
        }
        if (body.gstNumber !== undefined) {
            const gstValue = parseOptionalText(body.gstNumber, "GST number", 15);
            const gstNumber = gstValue ? normalizeGstNumber(gstValue) : null;
            validateGstNumber(gstNumber);
            data.gstNumber = gstNumber;
        }
        if (Object.keys(data).length === 0) {
            throw new SupplierError("No valid supplier fields were provided for update.");
        }
        const emailForValidation = body.email !== undefined
            ? typeof data.email === "string" || data.email === null
                ? data.email
                : existingSupplier.email
            : existingSupplier.email;
        const gstNumberForValidation = body.gstNumber !== undefined
            ? typeof data.gstNumber === "string" || data.gstNumber === null
                ? data.gstNumber
                : existingSupplier.gstNumber
            : existingSupplier.gstNumber;
        await validateUniqueSupplierFields(emailForValidation, gstNumberForValidation, id);
        const supplier = await prisma.supplier.update({
            where: { id },
            data,
        });
        return res.status(200).json({
            success: true,
            message: "Supplier updated successfully.",
            supplier,
        });
    }
    catch (error) {
        handleSupplierError(error, res, next);
    }
};
/**
 * PATCH /api/admin/suppliers/:id/status
 * Activate or deactivate a supplier.
 *
 * Suppliers with historical purchases are retained.
 */
export const updateAdminSupplierStatus = async (req, res, next) => {
    try {
        const id = getParam(req.params.id, "supplier ID");
        const body = getBody(req.body);
        const isActive = body.isActive;
        if (typeof isActive !== "boolean") {
            throw new SupplierError("isActive must be a boolean.");
        }
        const existingSupplier = await prisma.supplier.findUnique({
            where: { id },
            select: {
                id: true,
            },
        });
        if (!existingSupplier) {
            return res.status(404).json({
                success: false,
                message: "Supplier not found.",
            });
        }
        const supplier = await prisma.supplier.update({
            where: { id },
            data: { isActive },
        });
        return res.status(200).json({
            success: true,
            message: isActive
                ? "Supplier activated successfully."
                : "Supplier deactivated successfully.",
            supplier,
        });
    }
    catch (error) {
        handleSupplierError(error, res, next);
    }
};
