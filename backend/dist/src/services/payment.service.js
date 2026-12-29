import prisma from "../config/prisma.js";
export class PaymentProcessingError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "PaymentProcessingError";
        this.statusCode = statusCode;
    }
}
const CANCELLABLE_STATUSES = [
    "PLACED",
    "CONFIRMED",
    "PROCESSING",
    "PACKED",
];
export const processCapturedPayment = async (paymentId, gatewayPaymentId) => {
    // Get the order ID so we can lock the order before processing.
    const initialPayment = await prisma.payment.findUnique({
        where: {
            id: paymentId,
        },
        select: {
            orderId: true,
        },
    });
    if (!initialPayment) {
        throw new PaymentProcessingError("Payment record not found.", 404);
    }
    return prisma.$transaction(async (tx) => {
        /*
         * Lock order first.
         *
         * Cancellation and payment capture must use the same lock order:
         * Order -> Payment -> Inventory.
         */
        const lockedOrder = await tx.$queryRaw `
        SELECT "id"
        FROM "Order"
        WHERE "id" = ${initialPayment.orderId}
        FOR UPDATE
      `;
        if (lockedOrder.length !== 1) {
            throw new PaymentProcessingError("Order not found.", 404);
        }
        // Lock payment after locking its order.
        await tx.$queryRaw `
        SELECT "id"
        FROM "Payment"
        WHERE "id" = ${paymentId}
        FOR UPDATE
      `;
        const payment = await tx.payment.findUnique({
            where: {
                id: paymentId,
            },
            include: {
                order: {
                    include: {
                        items: true,
                    },
                },
            },
        });
        if (!payment) {
            throw new PaymentProcessingError("Payment record not found.", 404);
        }
        const order = payment.order;
        // Only online payments can be captured through Razorpay.
        if (payment.method !== "ONLINE") {
            throw new PaymentProcessingError("This is not an online payment.", 400);
        }
        // A completed refund must never be processed again.
        if (payment.status === "REFUNDED") {
            return {
                status: "REFUNDED",
                order,
            };
        }
        // An already-paid payment must not deduct stock again.
        if (payment.status === "PAID") {
            if (payment.gatewayPaymentId &&
                payment.gatewayPaymentId !== gatewayPaymentId) {
                throw new PaymentProcessingError("Payment ID does not match the recorded payment.", 409);
            }
            return {
                status: "PAID",
                order,
            };
        }
        // A capture for a cancelled order must be refunded.
        if (order.status === "CANCELLED" ||
            payment.status === "CANCELLED" ||
            payment.status === "REFUND_PENDING") {
            if (payment.gatewayPaymentId &&
                payment.gatewayPaymentId !== gatewayPaymentId) {
                throw new PaymentProcessingError("A different payment ID is already recorded for this order.", 409);
            }
            await tx.payment.update({
                where: {
                    id: payment.id,
                },
                data: {
                    status: "REFUND_PENDING",
                    gatewayPaymentId,
                    transactionId: gatewayPaymentId,
                },
            });
            return {
                status: "REFUND_REQUIRED",
                order,
            };
        }
        /*
         * FAILED is also accepted here.
         *
         * A payment.failed notification may arrive before a successful
         * capture notification. The capture must be reconciled against
         * the actual gateway payment.
         */
        if (payment.status !== "PENDING" && payment.status !== "FAILED") {
            throw new PaymentProcessingError("This payment is no longer eligible for capture processing.", 409);
        }
        if (payment.gatewayPaymentId &&
            payment.gatewayPaymentId !== gatewayPaymentId) {
            throw new PaymentProcessingError("A different gateway payment ID is already recorded.", 409);
        }
        // Build the total stock requirement for each product.
        const requiredStock = new Map();
        for (const item of order.items) {
            if (!item.productId) {
                throw new PaymentProcessingError(`Product information is missing for ${item.productName}.`, 409);
            }
            const quantity = item.area !== null ? Number(item.area) : Number(item.quantity);
            if (!Number.isFinite(quantity) || quantity <= 0) {
                throw new PaymentProcessingError(`Invalid stock quantity for ${item.productName}.`, 400);
            }
            requiredStock.set(item.productId, (requiredStock.get(item.productId) ?? 0) + quantity);
        }
        /*
         * Lock inventory rows in a consistent order.
         * This prevents another transaction from changing stock
         * between validation and deduction.
         */
        const productIds = [...requiredStock.keys()].sort();
        const inventoryByProduct = new Map();
        for (const productId of productIds) {
            const inventoryRows = await tx.$queryRaw `
          SELECT "quantity"
          FROM "Inventory"
          WHERE "productId" = ${productId}
          FOR UPDATE
        `;
            if (inventoryRows.length !== 1) {
                throw new PaymentProcessingError("Inventory record is missing for one or more products.", 409);
            }
            inventoryByProduct.set(productId, {
                quantity: Number(inventoryRows[0].quantity),
            });
        }
        // Validate ALL stock before deducting anything.
        let insufficientStock = false;
        for (const [productId, requiredQuantity] of requiredStock) {
            const inventory = inventoryByProduct.get(productId);
            if (!inventory ||
                !Number.isFinite(inventory.quantity) ||
                inventory.quantity < requiredQuantity) {
                insufficientStock = true;
                break;
            }
        }
        if (insufficientStock) {
            /*
             * Payment was captured but inventory is insufficient.
             * Do not deduct partial stock.
             * Cancel the eligible order and request a refund.
             */
            const cancelled = await tx.order.updateMany({
                where: {
                    id: order.id,
                    status: {
                        in: [...CANCELLABLE_STATUSES],
                    },
                },
                data: {
                    status: "CANCELLED",
                    cancelledAt: new Date(),
                    cancellationReason: "Order cancelled because sufficient inventory was unavailable after payment capture.",
                },
            });
            if (cancelled.count !== 1) {
                throw new PaymentProcessingError("Insufficient stock and the order could not be automatically cancelled. Please contact support.", 409);
            }
            await tx.payment.update({
                where: {
                    id: payment.id,
                },
                data: {
                    status: "REFUND_PENDING",
                    gatewayPaymentId,
                    transactionId: gatewayPaymentId,
                },
            });
            return {
                status: "REFUND_REQUIRED",
                order: {
                    ...order,
                    status: "CANCELLED",
                },
            };
        }
        // All inventory is available. Deduct stock.
        for (const [productId, quantity] of requiredStock) {
            await tx.inventory.update({
                where: {
                    productId,
                },
                data: {
                    quantity: {
                        decrement: quantity,
                    },
                },
            });
            await tx.stockMovement.create({
                data: {
                    productId,
                    type: "SALE",
                    quantity,
                    reference: order.orderNumber,
                    notes: `Stock deducted after successful payment for order ${order.orderNumber}.`,
                },
            });
        }
        // Mark payment as paid after successful stock validation.
        await tx.payment.update({
            where: {
                id: payment.id,
            },
            data: {
                status: "PAID",
                gatewayPaymentId,
                transactionId: gatewayPaymentId,
            },
        });
        /*
         * Remove only the original cart rows associated with this order.
         *
         * The updatedAt condition protects cart rows modified after
         * checkout. Newly added cart rows are not affected.
         */
        const cartItemSnapshots = order.items
            .filter((item) => item.cartItemId !== null && item.cartItemUpdatedAt !== null)
            .map((item) => ({
            id: item.cartItemId,
            updatedAt: item.cartItemUpdatedAt,
        }));
        if (cartItemSnapshots.length > 0) {
            await tx.cartItem.deleteMany({
                where: {
                    OR: cartItemSnapshots.map((snapshot) => ({
                        id: snapshot.id,
                        updatedAt: snapshot.updatedAt,
                    })),
                },
            });
        }
        return {
            status: "PAID",
            order,
        };
    }, {
        maxWait: 10000,
        timeout: 20000,
        isolationLevel: "ReadCommitted",
    });
};
