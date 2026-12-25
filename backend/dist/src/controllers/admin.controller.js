import { PaymentStatus, UserRole } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
export const getAdminDashboard = async (_req, res) => {
    try {
        const [totalOrders, totalCustomers, totalProducts, revenueResult, recentOrders, inventoryRecords,] = await Promise.all([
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
                orderBy: {
                    createdAt: "desc",
                },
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
                        select: {
                            method: true,
                            status: true,
                        },
                    },
                },
            }),
            prisma.inventory.findMany({
                where: {
                    product: {
                        isActive: true,
                    },
                },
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
        const lowStockProducts = inventoryRecords
            .filter((item) => Number(item.quantity) <= Number(item.minStock))
            .sort((a, b) => Number(a.quantity) - Number(b.quantity))
            .slice(0, 5)
            .map((item) => ({
            productId: item.product.id,
            name: item.product.name,
            sku: item.product.sku,
            unit: item.product.unit,
            quantity: Number(item.quantity),
            minStock: Number(item.minStock),
        }));
        const revenue = Number(revenueResult._sum.amount ?? 0);
        return res.status(200).json({
            success: true,
            dashboard: {
                stats: {
                    totalOrders,
                    totalCustomers,
                    totalProducts,
                    revenue,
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
                lowStockProducts,
            },
        });
    }
    catch (error) {
        console.error("Admin dashboard error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load admin dashboard",
        });
    }
};
