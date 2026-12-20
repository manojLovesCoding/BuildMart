import prisma from "../config/prisma.js";
// GET /api/orders
// Fetch all orders belonging to the logged-in customer
export const getMyOrders = async (req, res) => {
    try {
        const userId = req.user.id;
        const orders = await prisma.order.findMany({
            where: {
                userId,
            },
            select: {
                id: true,
                orderNumber: true,
                fulfillmentType: true,
                status: true,
                subtotal: true,
                taxAmount: true,
                deliveryCharge: true,
                totalAmount: true,
                createdAt: true,
                payments: {
                    select: {
                        id: true,
                        method: true,
                        status: true,
                        amount: true,
                        createdAt: true,
                    },
                    orderBy: {
                        createdAt: "desc",
                    },
                },
                _count: {
                    select: {
                        items: true,
                    },
                },
            },
            orderBy: {
                createdAt: "desc",
            },
        });
        return res.status(200).json({
            success: true,
            message: "Orders fetched successfully",
            count: orders.length,
            orders,
        });
    }
    catch (error) {
        console.error("Get my orders error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch orders",
        });
    }
};
// GET /api/orders/:id
// Fetch a specific order belonging to the logged-in customer
export const getMyOrderById = async (req, res) => {
    try {
        const userId = req.user.id;
        const orderId = Array.isArray(req.params.id)
            ? req.params.id[0]
            : req.params.id;
        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "Order ID is required",
            });
        }
        const order = await prisma.order.findFirst({
            where: {
                id: orderId,
                userId,
            },
            select: {
                id: true,
                orderNumber: true,
                fulfillmentType: true,
                status: true,
                deliveryName: true,
                deliveryPhone: true,
                addressLine: true,
                city: true,
                state: true,
                postalCode: true,
                subtotal: true,
                taxAmount: true,
                deliveryCharge: true,
                totalAmount: true,
                notes: true,
                createdAt: true,
                updatedAt: true,
                items: {
                    select: {
                        id: true,
                        productId: true,
                        productName: true,
                        sku: true,
                        unit: true,
                        quantity: true,
                        width: true,
                        height: true,
                        area: true,
                        unitPrice: true,
                        totalPrice: true,
                    },
                },
                payments: {
                    select: {
                        id: true,
                        method: true,
                        status: true,
                        amount: true,
                        transactionId: true,
                        createdAt: true,
                    },
                    orderBy: {
                        createdAt: "desc",
                    },
                },
            },
        });
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found",
            });
        }
        return res.status(200).json({
            success: true,
            message: "Order details fetched successfully",
            order,
        });
    }
    catch (error) {
        console.error("Get my order details error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch order details",
        });
    }
};
