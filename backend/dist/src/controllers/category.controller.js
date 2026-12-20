import prisma from "../config/prisma.js";
export const getCategories = async (_req, res) => {
    try {
        const categories = await prisma.category.findMany({
            where: {
                isActive: true,
                products: {
                    some: {
                        isActive: true,
                    },
                },
            },
            select: {
                id: true,
                name: true,
                slug: true,
                description: true,
                image: true,
                _count: {
                    select: {
                        products: {
                            where: {
                                isActive: true,
                            },
                        },
                    },
                },
            },
            orderBy: {
                name: "asc",
            },
        });
        return res.status(200).json({
            success: true,
            count: categories.length,
            categories,
        });
    }
    catch (error) {
        console.error("Get categories error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch categories",
        });
    }
};
