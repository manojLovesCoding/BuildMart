import prisma from "../../config/prisma.js";
function getQueryString(value) {
    return typeof value === "string" ? value.trim() : "";
}
function parseOptionalText(value, fieldName, maxLength) {
    if (value === undefined)
        return undefined;
    if (value === null)
        return null;
    if (typeof value !== "string") {
        throw new Error(`${fieldName} must be a string.`);
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
        throw new Error(`${fieldName} cannot exceed ${maxLength} characters.`);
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
        throw new Error("Please provide a valid email address.");
    }
}
function validatePhone(phone) {
    if (!phone) {
        throw new Error("Supplier phone number is required.");
    }
    if (phone.length < 7 || phone.length > 20) {
        throw new Error("Phone number must contain between 7 and 20 characters.");
    }
}
async function validateUniqueSupplierFields(email, gstNumber, excludeId) {
    const conditions = [];
    if (email) {
        conditions.push({
            email: {
                equals: email,
                mode: "insensitive",
            },
        });
    }
    if (gstNumber) {
        conditions.push({
            gstNumber: {
                equals: gstNumber,
                mode: "insensitive",
            },
        });
    }
    if (conditions.length === 0)
        return;
    const existingSupplier = await prisma.supplier.findFirst({
        where: {
            ...(excludeId ? { id: { not: excludeId } } : {}),
            OR: conditions,
        },
        select: {
            id: true,
            email: true,
            gstNumber: true,
        },
    });
    if (!existingSupplier)
        return;
    if (email && existingSupplier.email?.toLowerCase() === email.toLowerCase()) {
        throw new Error("A supplier with this email address already exists.");
    }
    if (gstNumber &&
        existingSupplier.gstNumber?.toUpperCase() === gstNumber.toUpperCase()) {
        throw new Error("A supplier with this GST number already exists.");
    }
}
/**
 * GET /api/manager/suppliers
 * List suppliers with search, filters, sorting and pagination.
 */
export const getManagerSuppliers = async (req, res) => {
    try {
        const search = getQueryString(req.query.search);
        const statusValue = getQueryString(req.query.status).toUpperCase();
        const sortValue = getQueryString(req.query.sort).toUpperCase();
        const status = statusValue === "" ? "ALL" : statusValue;
        const sort = sortValue === "" ? "NEWEST" : sortValue;
        if (!["ALL", "ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid supplier status filter.",
            });
        }
        if (!["NAME_ASC", "NAME_DESC", "NEWEST", "OLDEST", "PURCHASE_COUNT"].includes(sort)) {
            return res.status(400).json({
                success: false,
                message: "Invalid supplier sort option.",
            });
        }
        const pageValue = Number(req.query.page ?? 1);
        const limitValue = Number(req.query.limit ?? 10);
        if (!Number.isInteger(pageValue) ||
            pageValue < 1 ||
            !Number.isInteger(limitValue) ||
            limitValue < 1) {
            return res.status(400).json({
                success: false,
                message: "Page and limit must be positive integers.",
            });
        }
        const page = pageValue;
        const limit = Math.min(limitValue, 100);
        const skip = (page - 1) * limit;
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
            ? [{ name: "asc" }, { createdAt: "desc" }]
            : sort === "NAME_DESC"
                ? [{ name: "desc" }, { createdAt: "desc" }]
                : sort === "OLDEST"
                    ? [{ createdAt: "asc" }]
                    : sort === "PURCHASE_COUNT"
                        ? [
                            { purchases: { _count: "desc" } },
                            { name: "asc" },
                        ]
                        : [{ createdAt: "desc" }];
        const [suppliers, total] = await Promise.all([
            prisma.supplier.findMany({
                where,
                include: {
                    _count: {
                        select: {
                            purchases: true,
                        },
                    },
                },
                orderBy,
                skip,
                take: limit,
            }),
            prisma.supplier.count({ where }),
        ]);
        return res.status(200).json({
            success: true,
            suppliers: suppliers.map((supplier) => ({
                ...supplier,
                totalPurchases: supplier._count.purchases,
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
        console.error("Get manager suppliers error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch suppliers.",
        });
    }
};
/**
 * GET /api/manager/suppliers/:id
 * Get supplier details and recent purchase history.
 */
export const getManagerSupplierById = async (req, res) => {
    try {
        const id = String(req.params.id ?? "");
        const supplier = await prisma.supplier.findUnique({
            where: { id },
            include: {
                _count: {
                    select: {
                        purchases: true,
                    },
                },
                purchases: {
                    orderBy: {
                        createdAt: "desc",
                    },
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
        console.error("Get manager supplier error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch supplier details.",
        });
    }
};
/**
 * POST /api/manager/suppliers
 * Create a supplier.
 */
export const createManagerSupplier = async (req, res) => {
    try {
        const body = req.body;
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const phone = typeof body.phone === "string" ? body.phone.trim() : "";
        if (!name) {
            return res.status(400).json({
                success: false,
                message: "Supplier name is required.",
            });
        }
        if (name.length > 150) {
            return res.status(400).json({
                success: false,
                message: "Supplier name cannot exceed 150 characters.",
            });
        }
        validatePhone(phone);
        const emailValue = parseOptionalText(body.email, "Email", 254);
        const email = emailValue ? normalizeEmail(emailValue) : null;
        validateEmail(email);
        const address = parseOptionalText(body.address, "Address", 1000);
        const gstValue = parseOptionalText(body.gstNumber, "GST number", 15);
        const gstNumber = gstValue ? normalizeGstNumber(gstValue) : null;
        if (gstNumber && !/^[0-9A-Z]{15}$/.test(gstNumber)) {
            return res.status(400).json({
                success: false,
                message: "GST number must contain exactly 15 alphanumeric characters.",
            });
        }
        if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "isActive must be a boolean.",
            });
        }
        await validateUniqueSupplierFields(email, gstNumber);
        const supplier = await prisma.supplier.create({
            data: {
                name,
                phone,
                email,
                address,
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
        if (error instanceof Error) {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Create manager supplier error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to create supplier.",
        });
    }
};
/**
 * PATCH /api/manager/suppliers/:id
 * Update supplier details.
 */
export const updateManagerSupplier = async (req, res) => {
    try {
        const id = String(req.params.id ?? "");
        const body = req.body;
        const existingSupplier = await prisma.supplier.findUnique({
            where: { id },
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
                return res.status(400).json({
                    success: false,
                    message: "Supplier name must be a non-empty string.",
                });
            }
            const name = body.name.trim();
            if (name.length > 150) {
                return res.status(400).json({
                    success: false,
                    message: "Supplier name cannot exceed 150 characters.",
                });
            }
            data.name = name;
        }
        if (body.phone !== undefined) {
            if (typeof body.phone !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "Phone number must be a string.",
                });
            }
            data.phone = body.phone.trim();
            validatePhone(data.phone);
        }
        if (body.email !== undefined) {
            const emailValue = parseOptionalText(body.email, "Email", 254);
            data.email = emailValue ? normalizeEmail(emailValue) : null;
            validateEmail(data.email);
        }
        if (body.address !== undefined) {
            data.address = parseOptionalText(body.address, "Address", 1000) ?? null;
        }
        if (body.gstNumber !== undefined) {
            const gstValue = parseOptionalText(body.gstNumber, "GST number", 15);
            data.gstNumber = gstValue ? normalizeGstNumber(gstValue) : null;
            if (data.gstNumber && !/^[0-9A-Z]{15}$/.test(data.gstNumber)) {
                return res.status(400).json({
                    success: false,
                    message: "GST number must contain exactly 15 alphanumeric characters.",
                });
            }
        }
        if (Object.keys(data).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid supplier fields were provided for update.",
            });
        }
        await validateUniqueSupplierFields(data.email !== undefined ? data.email : existingSupplier.email, data.gstNumber !== undefined
            ? data.gstNumber
            : existingSupplier.gstNumber, id);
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
        if (error instanceof Error) {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Update manager supplier error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update supplier.",
        });
    }
};
/**
 * PATCH /api/manager/suppliers/:id/status
 * Activate or deactivate a supplier.
 *
 * Suppliers with historical purchases are retained.
 */
export const updateManagerSupplierStatus = async (req, res) => {
    try {
        const id = String(req.params.id ?? "");
        const { isActive } = req.body;
        if (typeof isActive !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "isActive must be a boolean.",
            });
        }
        const existingSupplier = await prisma.supplier.findUnique({
            where: { id },
            select: {
                id: true,
                isActive: true,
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
        console.error("Update manager supplier status error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update supplier status.",
        });
    }
};
