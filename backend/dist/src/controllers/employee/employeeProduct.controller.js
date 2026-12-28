import { ProductPricingType, } from "../../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";
class EmployeeProductError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "EmployeeProductError";
        this.statusCode = statusCode;
    }
}
const pricingTypes = Object.values(ProductPricingType);
function getString(value) {
    return typeof value === "string" ? value.trim() : undefined;
}
function getQueryString(value) {
    return typeof value === "string" ? value.trim() : undefined;
}
function getErrorResponse(res, error) {
    if (error instanceof EmployeeProductError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }
    console.error("Employee product error:", error);
    return res.status(500).json({
        success: false,
        message: "An unexpected error occurred while retrieving products.",
    });
}
const productListInclude = {
    category: {
        select: {
            id: true,
            name: true,
            slug: true,
        },
    },
    inventory: {
        select: {
            quantity: true,
            minStock: true,
            updatedAt: true,
        },
    },
    images: {
        orderBy: [
            { isPrimary: "desc" },
            { createdAt: "asc" },
        ],
    },
};
/**
 * GET /api/employee/products/categories
 *
 * Retrieve active product categories.
 */
export const getEmployeeProductCategories = async (_req, res) => {
    try {
        const categories = await prisma.category.findMany({
            where: {
                isActive: true,
            },
            select: {
                id: true,
                name: true,
                slug: true,
                description: true,
            },
            orderBy: {
                name: "asc",
            },
        });
        return res.status(200).json({
            success: true,
            message: "Product categories retrieved successfully.",
            categories,
        });
    }
    catch (error) {
        return getErrorResponse(res, error);
    }
};
/**
 * GET /api/employee/products
 *
 * Retrieve active products with search, filtering and pagination.
 */
export const getEmployeeProducts = async (req, res) => {
    try {
        const search = getQueryString(req.query.search);
        const categoryId = getQueryString(req.query.categoryId);
        const pricingType = getQueryString(req.query.pricingType);
        const sort = getQueryString(req.query.sort) || "newest";
        const pageValue = Number(getQueryString(req.query.page) || 1);
        const limitValue = Number(getQueryString(req.query.limit) || 10);
        if (!Number.isInteger(pageValue) ||
            pageValue < 1 ||
            !Number.isInteger(limitValue) ||
            limitValue < 1) {
            throw new EmployeeProductError("Page and limit must be positive whole numbers.");
        }
        if (limitValue > 50) {
            throw new EmployeeProductError("Limit cannot exceed 50.");
        }
        if (pricingType &&
            !pricingTypes.includes(pricingType)) {
            throw new EmployeeProductError("Invalid product pricing type.");
        }
        const validSortOptions = [
            "newest",
            "name_asc",
            "name_desc",
            "price_asc",
            "price_desc",
        ];
        if (!validSortOptions.includes(sort)) {
            throw new EmployeeProductError("Invalid product sort option.");
        }
        const orderBy = sort === "name_asc"
            ? { name: "asc" }
            : sort === "name_desc"
                ? { name: "desc" }
                : sort === "price_asc"
                    ? { price: "asc" }
                    : sort === "price_desc"
                        ? { price: "desc" }
                        : { createdAt: "desc" };
        const where = {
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
                        {
                            brand: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                    ],
                }
                : {}),
            ...(categoryId ? { categoryId } : {}),
            ...(pricingType
                ? { pricingType: pricingType }
                : {}),
        };
        const page = pageValue;
        const limit = limitValue;
        const skip = (page - 1) * limit;
        const [products, totalProducts] = await prisma.$transaction([
            prisma.product.findMany({
                where,
                include: productListInclude,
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
            message: "Products retrieved successfully.",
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
        return getErrorResponse(res, error);
    }
};
/**
 * GET /api/employee/products/:id
 *
 * Retrieve details of an active product.
 */
export const getEmployeeProductById = async (req, res) => {
    try {
        const id = getString(req.params.id);
        if (!id) {
            throw new EmployeeProductError("A valid product ID is required.");
        }
        const product = await prisma.product.findFirst({
            where: {
                id,
                isActive: true,
            },
            include: {
                category: {
                    select: {
                        id: true,
                        name: true,
                        slug: true,
                        isActive: true,
                    },
                },
                images: {
                    orderBy: [
                        { isPrimary: "desc" },
                        { createdAt: "asc" },
                    ],
                },
                inventory: true,
            },
        });
        if (!product) {
            throw new EmployeeProductError("Product not found.", 404);
        }
        return res.status(200).json({
            success: true,
            message: "Product details retrieved successfully.",
            product,
        });
    }
    catch (error) {
        return getErrorResponse(res, error);
    }
};
