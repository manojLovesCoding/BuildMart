import prisma from "../config/prisma.js";
// GET /api/products
// Fetch active products with search, filters, sorting and pagination
export const getProducts = async (req, res) => {
    try {
        const search = typeof req.query.search === "string"
            ? req.query.search.trim()
            : "";
        const category = typeof req.query.category === "string"
            ? req.query.category.trim()
            : "";
        const pricingType = typeof req.query.pricingType === "string"
            ? req.query.pricingType.trim().toUpperCase()
            : "";
        const minPrice = typeof req.query.minPrice === "string"
            ? Number(req.query.minPrice)
            : undefined;
        const maxPrice = typeof req.query.maxPrice === "string"
            ? Number(req.query.maxPrice)
            : undefined;
        const page = typeof req.query.page === "string"
            ? Number(req.query.page)
            : 1;
        const limit = typeof req.query.limit === "string"
            ? Number(req.query.limit)
            : 12;
        const sort = typeof req.query.sort === "string"
            ? req.query.sort
            : "newest";
        // Validate pagination
        if (!Number.isInteger(page) ||
            page < 1 ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 50) {
            return res.status(400).json({
                success: false,
                message: "Invalid page or limit. Limit must be between 1 and 50.",
            });
        }
        // Validate price filters
        if ((minPrice !== undefined &&
            (!Number.isFinite(minPrice) || minPrice < 0)) ||
            (maxPrice !== undefined &&
                (!Number.isFinite(maxPrice) || maxPrice < 0))) {
            return res.status(400).json({
                success: false,
                message: "Price filters must be valid non-negative numbers",
            });
        }
        if (minPrice !== undefined &&
            maxPrice !== undefined &&
            minPrice > maxPrice) {
            return res.status(400).json({
                success: false,
                message: "Minimum price cannot be greater than maximum price",
            });
        }
        // Validate pricing type
        if (pricingType &&
            !["FIXED", "AREA"].includes(pricingType)) {
            return res.status(400).json({
                success: false,
                message: "Invalid pricing type",
            });
        }
        // Validate sorting
        const allowedSortOptions = [
            "newest",
            "price_asc",
            "price_desc",
            "name_asc",
            "name_desc",
        ];
        if (!allowedSortOptions.includes(sort)) {
            return res.status(400).json({
                success: false,
                message: "Invalid sorting option",
            });
        }
        // Build product filters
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
        // Sorting
        const orderBy = sort === "price_asc"
            ? { price: "asc" }
            : sort === "price_desc"
                ? { price: "desc" }
                : sort === "name_asc"
                    ? { name: "asc" }
                    : sort === "name_desc"
                        ? { name: "desc" }
                        : { createdAt: "desc" };
        const skip = (page - 1) * limit;
        // Fetch products and total count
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
                        orderBy: [
                            {
                                isPrimary: "desc",
                            },
                            {
                                createdAt: "asc",
                            },
                        ],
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
        console.error("Get products error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch products",
        });
    }
};
// GET /api/products/:slug
// Fetch details of a single active product
export const getProductBySlug = async (req, res) => {
    try {
        const slug = Array.isArray(req.params.slug)
            ? req.params.slug[0]
            : req.params.slug;
        if (!slug) {
            return res.status(400).json({
                success: false,
                message: "Product slug is required",
            });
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
                    orderBy: [
                        {
                            isPrimary: "desc",
                        },
                        {
                            createdAt: "asc",
                        },
                    ],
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
        console.error("Get product details error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch product details",
        });
    }
};
