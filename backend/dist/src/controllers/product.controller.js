import prisma from "../config/prisma.js";
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 50;
const MAX_PAGE = 100_000;
const MAX_SEARCH_LENGTH = 100;
const MAX_CATEGORY_LENGTH = 100;
const ALLOWED_SORT_OPTIONS = [
    "newest",
    "price_asc",
    "price_desc",
    "name_asc",
    "name_desc",
];
class ProductQueryError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "ProductQueryError";
        this.statusCode = statusCode;
    }
}
const getQueryString = (value, fieldName) => {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== "string") {
        throw new ProductQueryError(`Invalid ${fieldName} query parameter.`);
    }
    return value.trim();
};
const getPositiveInteger = (value, fieldName, defaultValue, maximum) => {
    if (value === undefined) {
        return defaultValue;
    }
    if (typeof value !== "string" || !/^\d+$/.test(value)) {
        throw new ProductQueryError(`Invalid ${fieldName}.`);
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
        throw new ProductQueryError(`${fieldName} must be between 1 and ${maximum}.`);
    }
    return parsed;
};
const getPriceFilter = (value, fieldName) => {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== "string" || value.trim() === "") {
        throw new ProductQueryError(`${fieldName} must be a valid non-negative number.`);
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 999_999_999) {
        throw new ProductQueryError(`${fieldName} must be a valid non-negative number.`);
    }
    return parsed;
};
// GET /api/products
// Fetch active products with search, filters, sorting and pagination.
export const getProducts = async (req, res, next) => {
    try {
        const search = getQueryString(req.query.search, "search") ?? "";
        const category = getQueryString(req.query.category, "category") ?? "";
        const pricingType = (getQueryString(req.query.pricingType, "pricingType") ?? "").toUpperCase();
        const sort = getQueryString(req.query.sort, "sort") ?? "newest";
        const page = getPositiveInteger(req.query.page, "page", DEFAULT_PAGE, MAX_PAGE);
        const limit = getPositiveInteger(req.query.limit, "limit", DEFAULT_LIMIT, MAX_LIMIT);
        const minPrice = getPriceFilter(req.query.minPrice, "minPrice");
        const maxPrice = getPriceFilter(req.query.maxPrice, "maxPrice");
        // Validate search and category lengths.
        if (search.length > MAX_SEARCH_LENGTH) {
            throw new ProductQueryError(`Search cannot exceed ${MAX_SEARCH_LENGTH} characters.`);
        }
        if (category.length > MAX_CATEGORY_LENGTH) {
            throw new ProductQueryError(`Category cannot exceed ${MAX_CATEGORY_LENGTH} characters.`);
        }
        // Validate price filters.
        if (minPrice !== undefined &&
            maxPrice !== undefined &&
            minPrice > maxPrice) {
            throw new ProductQueryError("Minimum price cannot be greater than maximum price.");
        }
        // Validate pricing type.
        if (pricingType && !["FIXED", "AREA"].includes(pricingType)) {
            throw new ProductQueryError("Invalid pricing type.");
        }
        // Validate sorting.
        if (!ALLOWED_SORT_OPTIONS.includes(sort)) {
            throw new ProductQueryError("Invalid sorting option.");
        }
        const skip = (page - 1) * limit;
        if (!Number.isSafeInteger(skip)) {
            throw new ProductQueryError("Invalid pagination offset.");
        }
        // Build product filters.
        const where = {
            isActive: true,
            category: {
                isActive: true,
                ...(category ? { slug: category } : {}),
            },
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
                        {
                            brand: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                    ],
                }
                : {}),
            ...(pricingType
                ? {
                    pricingType: pricingType,
                }
                : {}),
            ...(minPrice !== undefined || maxPrice !== undefined
                ? {
                    price: {
                        ...(minPrice !== undefined ? { gte: minPrice } : {}),
                        ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
                    },
                }
                : {}),
        };
        // Stable sorting prevents inconsistent ordering between pages.
        const orderBy = sort === "price_asc"
            ? [{ price: "asc" }, { id: "asc" }]
            : sort === "price_desc"
                ? [{ price: "desc" }, { id: "asc" }]
                : sort === "name_asc"
                    ? [{ name: "asc" }, { id: "asc" }]
                    : sort === "name_desc"
                        ? [{ name: "desc" }, { id: "asc" }]
                        : [{ createdAt: "desc" }, { id: "asc" }];
        // Fetch products and total count.
        const [products, totalProducts] = await Promise.all([
            prisma.product.findMany({
                where,
                select: {
                    id: true,
                    name: true,
                    slug: true,
                    sku: true,
                    description: true,
                    brand: true,
                    pricingType: true,
                    unit: true,
                    price: true,
                    thickness: true,
                    category: {
                        select: {
                            id: true,
                            name: true,
                            slug: true,
                        },
                    },
                    images: {
                        select: {
                            id: true,
                            imageUrl: true,
                            altText: true,
                            isPrimary: true,
                        },
                        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
                    },
                    inventory: {
                        select: {
                            quantity: true,
                        },
                    },
                },
                orderBy,
                skip,
                take: limit,
            }),
            prisma.product.count({
                where,
            }),
        ]);
        const totalPages = Math.ceil(totalProducts / limit);
        return res.status(200).json({
            success: true,
            message: "Products fetched successfully",
            products,
            pagination: {
                currentPage: page,
                limit,
                totalProducts,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1,
            },
        });
    }
    catch (error) {
        if (error instanceof ProductQueryError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        return next(error);
    }
};
// GET /api/products/:slug
// Fetch details of a single active product.
export const getProductBySlug = async (req, res, next) => {
    try {
        const slug = Array.isArray(req.params.slug)
            ? req.params.slug[0]
            : req.params.slug;
        if (!slug || slug.trim().length === 0) {
            throw new ProductQueryError("Product slug is required.");
        }
        if (slug.length > 200) {
            throw new ProductQueryError("Invalid product slug.");
        }
        const product = await prisma.product.findFirst({
            where: {
                slug,
                isActive: true,
                category: {
                    isActive: true,
                },
            },
            select: {
                id: true,
                name: true,
                slug: true,
                sku: true,
                description: true,
                brand: true,
                pricingType: true,
                unit: true,
                price: true,
                thickness: true,
                category: {
                    select: {
                        id: true,
                        name: true,
                        slug: true,
                        description: true,
                        image: true,
                    },
                },
                images: {
                    select: {
                        id: true,
                        imageUrl: true,
                        altText: true,
                        isPrimary: true,
                    },
                    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
                },
                inventory: {
                    select: {
                        quantity: true,
                        minStock: true,
                    },
                },
            },
        });
        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found",
            });
        }
        return res.status(200).json({
            success: true,
            message: "Product details fetched successfully",
            product,
        });
    }
    catch (error) {
        if (error instanceof ProductQueryError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        return next(error);
    }
};
