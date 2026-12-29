import { Prisma } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_PAGE = 100000;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
const MAX_CATEGORY_NAME_LENGTH = 100;
const MAX_SLUG_LENGTH = 100;
class CategoryError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "CategoryError";
        this.statusCode = statusCode;
    }
}
function getQueryString(value, fieldName) {
    if (value === undefined)
        return "";
    if (typeof value !== "string") {
        throw new CategoryError(`${fieldName} must be a single string value.`);
    }
    return value.trim();
}
function parsePositiveInteger(value, defaultValue, fieldName, maximum) {
    if (value === undefined)
        return defaultValue;
    if (typeof value !== "string" || !/^\d+$/.test(value.trim())) {
        throw new CategoryError(`${fieldName} must be a positive integer.`);
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
        throw new CategoryError(`${fieldName} must be between 1 and ${maximum}.`);
    }
    return parsed;
}
function getRequestBody(body) {
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
        throw new CategoryError("Request body must be a valid object.");
    }
    return body;
}
function getCategoryId(value) {
    if (typeof value !== "string" || !value.trim() || value.length > 100) {
        throw new CategoryError("Invalid category ID.", 400);
    }
    return value.trim();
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
        throw new CategoryError("A valid category slug could not be generated.");
    }
    if (baseSlug.length > MAX_SLUG_LENGTH) {
        throw new CategoryError(`Category slug cannot exceed ${MAX_SLUG_LENGTH} characters.`);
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
        const suffix = `-${counter}`;
        if (baseSlug.length + suffix.length > MAX_SLUG_LENGTH) {
            throw new CategoryError("Unable to generate a unique category slug.");
        }
        slug = `${baseSlug}${suffix}`;
        counter += 1;
    }
}
function parseOptionalText(value, fieldName, maxLength) {
    if (value === undefined)
        return undefined;
    if (value === null)
        return null;
    if (typeof value !== "string") {
        throw new CategoryError(`${fieldName} must be a string.`);
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
        throw new CategoryError(`${fieldName} cannot exceed ${maxLength} characters.`);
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
        throw new CategoryError("Category image must be a valid HTTP or HTTPS URL.");
    }
}
function getCategoryStatus(value) {
    const status = value.toUpperCase();
    if (status !== "ALL" && status !== "ACTIVE" && status !== "INACTIVE") {
        throw new CategoryError("Invalid category status filter.");
    }
    return status;
}
/**
 * GET /api/admin/categories
 * List categories with search, status filters, and pagination.
 */
export const getAdminCategories = async (req, res, next) => {
    try {
        const search = getQueryString(req.query.search, "Search");
        if (search.length > MAX_SEARCH_LENGTH) {
            throw new CategoryError(`Search cannot exceed ${MAX_SEARCH_LENGTH} characters.`);
        }
        const status = getCategoryStatus(getQueryString(req.query.status, "Status"));
        const requestedPage = parsePositiveInteger(req.query.page, DEFAULT_PAGE, "Page", MAX_PAGE);
        const limit = parsePositiveInteger(req.query.limit, DEFAULT_LIMIT, "Limit", MAX_LIMIT);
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
        const total = await prisma.category.count({ where });
        const totalPages = Math.ceil(total / limit);
        const page = totalPages > 0 ? Math.min(requestedPage, totalPages) : DEFAULT_PAGE;
        const skip = (page - 1) * limit;
        const categories = await prisma.category.findMany({
            where,
            include: {
                _count: {
                    select: {
                        products: true,
                    },
                },
            },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            skip,
            take: limit,
        });
        return res.status(200).json({
            success: true,
            categories,
            pagination: {
                page,
                limit,
                total,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1,
            },
        });
    }
    catch (error) {
        if (error instanceof CategoryError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        return next(error);
    }
};
/**
 * GET /api/admin/categories/:id
 * Get category details.
 */
export const getAdminCategoryById = async (req, res, next) => {
    try {
        const id = getCategoryId(req.params.id);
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
                    orderBy: [{ name: "asc" }, { id: "asc" }],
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
        if (error instanceof CategoryError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        return next(error);
    }
};
/**
 * POST /api/admin/categories
 * Create a category.
 */
export const createAdminCategory = async (req, res, next) => {
    try {
        const body = getRequestBody(req.body);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (!name) {
            throw new CategoryError("Category name is required.");
        }
        if (name.length > MAX_CATEGORY_NAME_LENGTH) {
            throw new CategoryError(`Category name cannot exceed ${MAX_CATEGORY_NAME_LENGTH} characters.`);
        }
        if (body.slug !== undefined &&
            body.slug !== null &&
            typeof body.slug !== "string") {
            throw new CategoryError("Slug must be a string.");
        }
        const requestedSlug = typeof body.slug === "string" && body.slug.trim()
            ? body.slug.trim()
            : name;
        const slug = await generateUniqueSlug(requestedSlug);
        const description = parseOptionalText(body.description, "Description", 1000);
        const image = parseOptionalText(body.image, "Image URL", 2048);
        validateImageUrl(image);
        if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
            throw new CategoryError("isActive must be a boolean.");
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
        if (error instanceof CategoryError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        return next(error);
    }
};
/**
 * PATCH /api/admin/categories/:id
 * Update category details.
 */
export const updateAdminCategory = async (req, res, next) => {
    try {
        const id = getCategoryId(req.params.id);
        const body = getRequestBody(req.body);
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
                throw new CategoryError("Category name must be a non-empty string.");
            }
            const name = body.name.trim();
            if (name.length > MAX_CATEGORY_NAME_LENGTH) {
                throw new CategoryError(`Category name cannot exceed ${MAX_CATEGORY_NAME_LENGTH} characters.`);
            }
            data.name = name;
        }
        if (body.slug !== undefined &&
            body.slug !== null &&
            typeof body.slug !== "string") {
            throw new CategoryError("Slug must be a string.");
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
            throw new CategoryError("No valid category fields were provided for update.");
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
        if (error instanceof CategoryError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        return next(error);
    }
};
/**
 * PATCH /api/admin/categories/:id/status
 * Activate or deactivate a category.
 *
 * Deactivation is blocked while active products belong to the category.
 */
export const updateAdminCategoryStatus = async (req, res, next) => {
    try {
        const id = getCategoryId(req.params.id);
        const body = getRequestBody(req.body);
        const { isActive } = body;
        if (typeof isActive !== "boolean") {
            throw new CategoryError("isActive must be a boolean.");
        }
        const category = await prisma.$transaction(async (tx) => {
            const existingCategory = await tx.category.findUnique({
                where: { id },
                select: {
                    id: true,
                    isActive: true,
                },
            });
            if (!existingCategory) {
                throw new CategoryError("Category not found.", 404);
            }
            if (!isActive) {
                const activeProductCount = await tx.product.count({
                    where: {
                        categoryId: id,
                        isActive: true,
                    },
                });
                if (activeProductCount > 0) {
                    throw new CategoryError(`This category cannot be deactivated because it contains ${activeProductCount} active product(s). Deactivate or reassign those products first.`, 409);
                }
            }
            return tx.category.update({
                where: { id },
                data: { isActive },
            });
        }, {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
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
        if (error instanceof CategoryError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        return next(error);
    }
};
