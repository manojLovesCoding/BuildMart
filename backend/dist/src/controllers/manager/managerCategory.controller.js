import prisma from "../../config/prisma.js";
function getQueryString(value) {
    return typeof value === "string" ? value.trim() : "";
}
function slugify(value) {
    return value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}
async function generateUniqueSlug(value, excludeId) {
    const baseSlug = slugify(value);
    if (!baseSlug) {
        throw new Error("A valid category slug could not be generated.");
    }
    let slug = baseSlug;
    let counter = 2;
    while (true) {
        const existingCategory = await prisma.category.findFirst({
            where: {
                slug,
                ...(excludeId ? { id: { not: excludeId } } : {}),
            },
            select: {
                id: true,
            },
        });
        if (!existingCategory) {
            return slug;
        }
        slug = `${baseSlug}-${counter}`;
        counter += 1;
    }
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
function validateImageUrl(value) {
    if (!value)
        return;
    try {
        const url = new URL(value);
        if (!["http:", "https:"].includes(url.protocol)) {
            throw new Error();
        }
    }
    catch {
        throw new Error("Category image must be a valid HTTP or HTTPS URL.");
    }
}
/**
 * GET /api/manager/categories
 * List categories with search, status filters, and pagination.
 */
export const getManagerCategories = async (req, res) => {
    try {
        const search = getQueryString(req.query.search);
        const statusValue = getQueryString(req.query.status).toUpperCase();
        const status = statusValue === "" ? "ALL" : statusValue;
        if (!["ALL", "ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid category status filter.",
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
                            slug: {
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
        const [categories, total] = await Promise.all([
            prisma.category.findMany({
                where,
                include: {
                    _count: {
                        select: {
                            products: true,
                        },
                    },
                },
                orderBy: {
                    name: "asc",
                },
                skip,
                take: limit,
            }),
            prisma.category.count({ where }),
        ]);
        return res.status(200).json({
            success: true,
            categories,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
    catch (error) {
        console.error("Get manager categories error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch categories.",
        });
    }
};
/**
 * GET /api/manager/categories/:id
 * Get category details.
 */
export const getManagerCategoryById = async (req, res) => {
    try {
        const id = String(req.params.id ?? "");
        const category = await prisma.category.findUnique({
            where: { id },
            include: {
                _count: {
                    select: {
                        products: true,
                    },
                },
                products: {
                    where: {
                        isActive: true,
                    },
                    select: {
                        id: true,
                        name: true,
                        sku: true,
                        slug: true,
                    },
                    orderBy: {
                        name: "asc",
                    },
                },
            },
        });
        if (!category) {
            return res.status(404).json({
                success: false,
                message: "Category not found.",
            });
        }
        return res.status(200).json({
            success: true,
            category,
        });
    }
    catch (error) {
        console.error("Get manager category error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch category details.",
        });
    }
};
/**
 * POST /api/manager/categories
 * Create a category.
 */
export const createManagerCategory = async (req, res) => {
    try {
        const body = req.body;
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (!name) {
            return res.status(400).json({
                success: false,
                message: "Category name is required.",
            });
        }
        if (name.length > 100) {
            return res.status(400).json({
                success: false,
                message: "Category name cannot exceed 100 characters.",
            });
        }
        const requestedSlug = typeof body.slug === "string" && body.slug.trim()
            ? body.slug.trim()
            : name;
        const slug = await generateUniqueSlug(requestedSlug);
        const description = parseOptionalText(body.description, "Description", 1000);
        const image = parseOptionalText(body.image, "Image URL", 2048);
        validateImageUrl(image);
        if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "isActive must be a boolean.",
            });
        }
        const category = await prisma.category.create({
            data: {
                name,
                slug,
                description,
                image,
                isActive: typeof body.isActive === "boolean" ? body.isActive : true,
            },
        });
        return res.status(201).json({
            success: true,
            message: "Category created successfully.",
            category,
        });
    }
    catch (error) {
        if (error instanceof Error) {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Create manager category error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to create category.",
        });
    }
};
/**
 * PATCH /api/manager/categories/:id
 * Update category details.
 */
export const updateManagerCategory = async (req, res) => {
    try {
        const id = String(req.params.id ?? "");
        const body = req.body;
        const existingCategory = await prisma.category.findUnique({
            where: { id },
        });
        if (!existingCategory) {
            return res.status(404).json({
                success: false,
                message: "Category not found.",
            });
        }
        const data = {};
        if (body.name !== undefined) {
            if (typeof body.name !== "string" || !body.name.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Category name must be a non-empty string.",
                });
            }
            const name = body.name.trim();
            if (name.length > 100) {
                return res.status(400).json({
                    success: false,
                    message: "Category name cannot exceed 100 characters.",
                });
            }
            data.name = name;
        }
        if (body.slug !== undefined || body.name !== undefined) {
            const requestedSlug = typeof body.slug === "string" && body.slug.trim()
                ? body.slug.trim()
                : (data.name ?? existingCategory.name);
            data.slug = await generateUniqueSlug(requestedSlug, id);
        }
        if (body.description !== undefined) {
            data.description =
                parseOptionalText(body.description, "Description", 1000) ?? null;
        }
        if (body.image !== undefined) {
            data.image = parseOptionalText(body.image, "Image URL", 2048) ?? null;
            validateImageUrl(data.image);
        }
        if (Object.keys(data).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid category fields were provided for update.",
            });
        }
        const category = await prisma.category.update({
            where: { id },
            data,
        });
        return res.status(200).json({
            success: true,
            message: "Category updated successfully.",
            category,
        });
    }
    catch (error) {
        if (error instanceof Error) {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Update manager category error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update category.",
        });
    }
};
/**
 * PATCH /api/manager/categories/:id/status
 * Activate or deactivate a category.
 *
 * Deactivation is blocked while active products belong to the category.
 */
export const updateManagerCategoryStatus = async (req, res) => {
    try {
        const id = String(req.params.id ?? "");
        const { isActive } = req.body;
        if (typeof isActive !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "isActive must be a boolean.",
            });
        }
        const existingCategory = await prisma.category.findUnique({
            where: { id },
            select: {
                id: true,
                isActive: true,
            },
        });
        if (!existingCategory) {
            return res.status(404).json({
                success: false,
                message: "Category not found.",
            });
        }
        if (!isActive) {
            const activeProductCount = await prisma.product.count({
                where: {
                    categoryId: id,
                    isActive: true,
                },
            });
            if (activeProductCount > 0) {
                return res.status(409).json({
                    success: false,
                    message: "This category cannot be deactivated because it contains active products. Deactivate or reassign those products first.",
                    activeProductCount,
                });
            }
        }
        const category = await prisma.category.update({
            where: { id },
            data: { isActive },
        });
        return res.status(200).json({
            success: true,
            message: isActive
                ? "Category activated successfully."
                : "Category deactivated successfully.",
            category,
        });
    }
    catch (error) {
        console.error("Update manager category status error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update category status.",
        });
    }
};
