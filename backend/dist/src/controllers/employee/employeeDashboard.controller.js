import { OrderStatus } from "../../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";
export const getEmployeeDashboard = async (_req, res, next) => {
    try {
        const [totalOrders, pendingOrders, recentOrders, lowStockRecords] = await Promise.all([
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
            prisma.order.findMany({
                take: 5,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
            prisma.inventory.findMany({
                where: {
                    product: {
                        isActive: true,
                    },
                    quantity: {
                        lte: prisma.inventory.fields.minStock,
                    },
                },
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
        const lowStockProducts = lowStockRecords.map((item) => ({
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
                },
                recentOrders: recentOrders.map((order) => ({
                    id: order.id,
                    orderNumber: order.orderNumber,
                    customerName: order.user.name,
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
        next(error);
    }
};
