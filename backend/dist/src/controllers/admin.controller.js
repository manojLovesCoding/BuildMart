import { PaymentStatus, UserRole } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
export const getAdminDashboard = async (_req, res, next) => {
    try {
        const lowStockWhere = {
            product: {
                isActive: true,
            },
            quantity: {
                lte: prisma.inventory.fields.minStock,
            },
        };
        const [totalOrders, totalCustomers, totalProducts, revenueResult, recentOrders, lowStockCount, lowStockProducts,] = await Promise.all([
            prisma.order.count(),
            prisma.user.count({
                where: {
                    role: UserRole.CUSTOMER,
                },
            }),
            prisma.product.count({
                where: {
                    isActive: true,
                },
            }),
            prisma.payment.aggregate({
                where: {
                    status: {
                        in: [PaymentStatus.PAID, PaymentStatus.COD_COLLECTED],
                    },
                },
                _sum: {
                    amount: true,
                },
            }),
            prisma.order.findMany({
                take: 5,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                select: {
                    id: true,
                    orderNumber: true,
                    status: true,
                    totalAmount: true,
                    createdAt: true,
                    user: {
                        select: {
                            name: true,
                            email: true,
                        },
                    },
                    payments: {
                        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                        take: 1,
                        select: {
                            method: true,
                            status: true,
                        },
                    },
                },
            }),
            prisma.inventory.count({
                where: lowStockWhere,
            }),
            prisma.inventory.findMany({
                where: lowStockWhere,
                take: 5,
                orderBy: [{ quantity: "asc" }, { productId: "asc" }],
                select: {
                    quantity: true,
                    minStock: true,
                    product: {
                        select: {
                            id: true,
                            name: true,
                            sku: true,
                            unit: true,
                        },
                    },
                },
            }),
        ]);
        const revenue = Number(revenueResult._sum.amount ?? 0);
        return res.status(200).json({
            success: true,
            dashboard: {
                stats: {
                    totalOrders,
                    totalCustomers,
                    totalProducts,
                    revenue,
                    lowStockCount,
                },
                recentOrders: recentOrders.map((order) => ({
                    id: order.id,
                    orderNumber: order.orderNumber,
                    customerName: order.user.name,
                    customerEmail: order.user.email,
                    status: order.status,
                    totalAmount: Number(order.totalAmount),
                    paymentMethod: order.payments[0]?.method ?? null,
                    paymentStatus: order.payments[0]?.status ?? null,
                    createdAt: order.createdAt,
                })),
                lowStockProducts: lowStockProducts.map((item) => ({
                    productId: item.product.id,
                    name: item.product.name,
                    sku: item.product.sku,
                    unit: item.product.unit,
                    quantity: Number(item.quantity),
                    minStock: Number(item.minStock),
                })),
            },
        });
    }
    catch (error) {
        return next(error);
    }
};
