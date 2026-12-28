import { OrderStatus, UserRole, } from "../../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";
export const getManagerDashboard = async (_req, res) => {
    try {
        const [totalOrders, pendingOrders, totalCustomers, totalProducts, recentOrders, inventoryRecords,] = await Promise.all([
            prisma.order.count(),
            prisma.order.count({
                where: {
                    status: {
                        in: [
                            OrderStatus.PLACED,
                            OrderStatus.CONFIRMED,
                            OrderStatus.PROCESSING,
                            OrderStatus.PACKED,
                        ],
                    },
                },
            }),
            prisma.user.count({
                where: {
                    role: UserRole.CUSTOMER,
                    isActive: true,
                },
            }),
            prisma.product.count({
                where: {
                    isActive: true,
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
                    fulfillmentType: true,
                    totalAmount: true,
                    createdAt: true,
                    user: {
                        select: {
                            name: true,
                            email: true,
                        },
                    },
                    payments: {
                        orderBy: {
                            createdAt: "desc",
                        },
                        take: 1,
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
        res.status(200).json({
            success: true,
            dashboard: {
                stats: {
                    totalOrders,
                    pendingOrders,
                    totalCustomers,
                    totalProducts,
                },
                recentOrders: recentOrders.map((order) => ({
                    id: order.id,
                    orderNumber: order.orderNumber,
                    customerName: order.user.name,
                    customerEmail: order.user.email,
                    status: order.status,
                    fulfillmentType: order.fulfillmentType,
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
        console.error("Manager dashboard error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to load manager dashboard.",
        });
    }
};
