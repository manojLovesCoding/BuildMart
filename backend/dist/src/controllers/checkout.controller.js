import { randomBytes } from "node:crypto";
import Razorpay from "razorpay";
import prisma from "../config/prisma.js";
import { env } from "../config/env.js";
class CheckoutError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.statusCode = statusCode;
    }
}
const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const roundStock = (value) => Math.round((value + Number.EPSILON) * 1000) / 1000;
export const getCheckoutSettings = async (_req, res) => {
    try {
        const settings = await prisma.storeSettings.upsert({
            where: {
                id: "default",
            },
            update: {},
            create: {
                id: "default",
            },
            select: {
                gstRate: true,
                deliveryCharge: true,
                allowHomeDelivery: true,
                allowStorePickup: true,
                isStoreOpen: true,
            },
        });
        return res.status(200).json({
            success: true,
            settings: {
                gstRate: Number(settings.gstRate),
                deliveryCharge: Number(settings.deliveryCharge),
                allowHomeDelivery: settings.allowHomeDelivery,
                allowStorePickup: settings.allowStorePickup,
                isStoreOpen: settings.isStoreOpen,
            },
        });
    }
    catch (error) {
        console.error("Checkout settings error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load checkout settings.",
        });
    }
};
const generateOrderNumber = () => {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const suffix = randomBytes(4).toString("hex").toUpperCase();
    return `BM-${date}-${suffix}`;
};
const getRazorpayInstance = () => {
    const keyId = env.RAZORPAY_KEY_ID;
    const keySecret = env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
        throw new Error("Razorpay credentials are not configured.");
    }
    return {
        keyId,
        instance: new Razorpay({
            key_id: keyId,
            key_secret: keySecret,
        }),
    };
};
export const createCheckout = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }
        const { addressId, fulfillmentType, paymentMethod, notes } = req.body;
        if (fulfillmentType !== "HOME_DELIVERY" &&
            fulfillmentType !== "STORE_PICKUP") {
            return res.status(400).json({
                success: false,
                message: "Please select a valid fulfillment type.",
            });
        }
        if (paymentMethod !== "COD" && paymentMethod !== "ONLINE") {
            return res.status(400).json({
                success: false,
                message: "Please select a valid payment method.",
            });
        }
        if (fulfillmentType === "HOME_DELIVERY" && !addressId) {
            return res.status(400).json({
                success: false,
                message: "Please select a delivery address.",
            });
        }
        if (notes !== undefined &&
            (typeof notes !== "string" || notes.length > 500)) {
            return res.status(400).json({
                success: false,
                message: "Order notes must not exceed 500 characters.",
            });
        }
        // Initialize Razorpay only for online payments.
        let razorpayKeyId = null;
        let razorpayInstance = null;
        if (paymentMethod === "ONLINE") {
            const razorpay = getRazorpayInstance();
            razorpayKeyId = razorpay.keyId;
            razorpayInstance = razorpay.instance;
        }
        const result = await prisma.$transaction(async (tx) => {
            // Load the persisted store configuration.
            // Create the default record if settings have not been initialized.
            const settings = await tx.storeSettings.upsert({
                where: {
                    id: "default",
                },
                update: {},
                create: {
                    id: "default",
                },
            });
            if (!settings.isStoreOpen) {
                throw new CheckoutError("The store is currently closed and is not accepting new orders.", 409);
            }
            if (fulfillmentType === "HOME_DELIVERY" &&
                !settings.allowHomeDelivery) {
                throw new CheckoutError("Home delivery is currently unavailable. Please select store pickup.", 409);
            }
            if (fulfillmentType === "STORE_PICKUP" && !settings.allowStorePickup) {
                throw new CheckoutError("Store pickup is currently unavailable. Please select home delivery.", 409);
            }
            const gstRate = Number(settings.gstRate);
            const configuredDeliveryCharge = Number(settings.deliveryCharge);
            if (!Number.isFinite(gstRate) ||
                gstRate < 0 ||
                gstRate > 100 ||
                !Number.isFinite(configuredDeliveryCharge) ||
                configuredDeliveryCharge < 0) {
                throw new CheckoutError("Store pricing settings are invalid. Please contact the store administrator.", 500);
            }
            const cart = await tx.cart.findUnique({
                where: { userId },
                include: {
                    items: {
                        include: {
                            product: {
                                include: {
                                    inventory: true,
                                    category: {
                                        select: {
                                            isActive: true,
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            });
            if (!cart || cart.items.length === 0) {
                throw new CheckoutError("Your cart is empty.", 400);
            }
            let address = null;
            if (fulfillmentType === "HOME_DELIVERY") {
                address = await tx.address.findFirst({
                    where: {
                        id: addressId,
                        userId,
                    },
                });
                if (!address) {
                    throw new CheckoutError("The selected delivery address is invalid.", 404);
                }
            }
            let subtotal = 0;
            const orderItems = [];
            const requiredStock = new Map();
            for (const item of cart.items) {
                const product = item.product;
                if (!product || !product.isActive || !product.category.isActive) {
                    throw new CheckoutError("One or more products in your cart are no longer available.", 400);
                }
                const quantity = Number(item.quantity);
                const unitPrice = Number(product.price);
                if (!Number.isFinite(quantity) || quantity <= 0) {
                    throw new CheckoutError("Invalid product quantity.", 400);
                }
                if (!Number.isFinite(unitPrice) || unitPrice < 0) {
                    throw new CheckoutError("Invalid product price.", 400);
                }
                let area = null;
                let stockRequired = quantity;
                if (product.pricingType === "AREA") {
                    const width = Number(item.width);
                    const height = Number(item.height);
                    if (!Number.isFinite(width) ||
                        !Number.isFinite(height) ||
                        width <= 0 ||
                        height <= 0) {
                        throw new CheckoutError(`Please enter valid dimensions for ${product.name}.`, 400);
                    }
                    area = roundStock((width * height * quantity) / 144);
                    stockRequired = area;
                }
                const itemSubtotal = product.pricingType === "AREA"
                    ? roundMoney((area ?? 0) * unitPrice)
                    : roundMoney(quantity * unitPrice);
                const availableStock = Number(product.inventory?.quantity ?? 0);
                if (!product.inventory || availableStock < stockRequired) {
                    throw new CheckoutError(`Insufficient stock for ${product.name}. Available: ${availableStock}.`, 400);
                }
                requiredStock.set(product.id, roundStock((requiredStock.get(product.id) ?? 0) + stockRequired));
                subtotal = roundMoney(subtotal + itemSubtotal);
                orderItems.push({
                    productId: product.id,
                    // Online orders retain the original cart row reference.
                    // COD orders clear the cart inside this transaction.
                    cartItemId: paymentMethod === "ONLINE" ? item.id : null,
                    cartItemUpdatedAt: paymentMethod === "ONLINE" ? item.updatedAt : null,
                    productName: product.name,
                    sku: product.sku,
                    unit: product.unit,
                    quantity,
                    width: item.width === null ? null : Number(item.width),
                    height: item.height === null ? null : Number(item.height),
                    area,
                    unitPrice,
                    totalPrice: itemSubtotal,
                });
            }
            // Calculate tax and delivery from persisted store settings.
            const taxAmount = roundMoney(subtotal * (gstRate / 100));
            const deliveryCharge = fulfillmentType === "HOME_DELIVERY"
                ? roundMoney(configuredDeliveryCharge)
                : 0;
            const totalAmount = roundMoney(subtotal + taxAmount + deliveryCharge);
            const orderNumber = generateOrderNumber();
            // COD orders deduct stock immediately.
            // ONLINE orders deduct stock after successful payment verification.
            if (paymentMethod === "COD") {
                for (const [productId, quantity] of requiredStock.entries()) {
                    const inventoryUpdate = await tx.inventory.updateMany({
                        where: {
                            productId,
                            quantity: {
                                gte: quantity,
                            },
                        },
                        data: {
                            quantity: {
                                decrement: quantity,
                            },
                        },
                    });
                    if (inventoryUpdate.count !== 1) {
                        throw new CheckoutError("Some products have insufficient stock. Please update your cart.", 400);
                    }
                    await tx.stockMovement.create({
                        data: {
                            productId,
                            type: "SALE",
                            quantity,
                            reference: orderNumber,
                            notes: `Stock deducted for order ${orderNumber}.`,
                        },
                    });
                }
            }
            const order = await tx.order.create({
                data: {
                    orderNumber,
                    userId,
                    addressId: address?.id ?? null,
                    fulfillmentType,
                    status: "PLACED",
                    deliveryName: address?.fullName ?? null,
                    deliveryPhone: address?.phone ?? null,
                    addressLine: address?.addressLine ?? null,
                    city: address?.city ?? null,
                    state: address?.state ?? null,
                    postalCode: address?.postalCode ?? null,
                    subtotal,
                    taxAmount,
                    deliveryCharge,
                    totalAmount,
                    notes: notes?.trim() || null,
                    items: {
                        create: orderItems,
                    },
                    payments: {
                        create: {
                            method: paymentMethod,
                            status: paymentMethod === "COD" ? "COD_PENDING" : "PENDING",
                            amount: totalAmount,
                        },
                    },
                },
                include: {
                    items: true,
                    payments: true,
                },
            });
            // Clear cart immediately only for COD orders.
            if (paymentMethod === "COD") {
                await tx.cartItem.deleteMany({
                    where: {
                        cartId: cart.id,
                    },
                });
            }
            return order;
        }, {
            maxWait: 10000,
            timeout: 15000,
            isolationLevel: "Serializable",
        });
        // Create Razorpay order for online payment.
        if (paymentMethod === "ONLINE" && razorpayInstance && razorpayKeyId) {
            try {
                const razorpayOrder = await razorpayInstance.orders.create({
                    amount: Math.round(Number(result.totalAmount) * 100),
                    currency: "INR",
                    receipt: result.orderNumber,
                    notes: {
                        orderId: result.id,
                        orderNumber: result.orderNumber,
                        userId,
                    },
                });
                const payment = result.payments[0];
                if (!payment) {
                    throw new Error("Payment record was not created.");
                }
                await prisma.payment.update({
                    where: {
                        id: payment.id,
                    },
                    data: {
                        gatewayOrderId: razorpayOrder.id,
                    },
                });
                return res.status(201).json({
                    success: true,
                    message: "Order created. Complete your online payment.",
                    order: result,
                    razorpay: {
                        keyId: razorpayKeyId,
                        orderId: razorpayOrder.id,
                        amount: razorpayOrder.amount,
                        currency: razorpayOrder.currency,
                    },
                });
            }
            catch (razorpayError) {
                const error = razorpayError;
                console.error("========== RAZORPAY ERROR ==========");
                console.error("Message:", error.message);
                console.error("Status Code:", error.statusCode);
                console.error("Error Code:", error.error?.code);
                console.error("Description:", error.error?.description);
                console.error("Reason:", error.error?.reason);
                console.error("Metadata:", error.error?.metadata);
                console.error("====================================");
                // Mark the failed payment and cancel its order.
                await prisma.$transaction([
                    prisma.payment.updateMany({
                        where: {
                            orderId: result.id,
                            status: "PENDING",
                        },
                        data: {
                            status: "FAILED",
                        },
                    }),
                    prisma.order.update({
                        where: {
                            id: result.id,
                        },
                        data: {
                            status: "CANCELLED",
                        },
                    }),
                ]);
                return res.status(502).json({
                    success: false,
                    message: "Unable to start online payment. Please try placing your order again.",
                });
            }
        }
        return res.status(201).json({
            success: true,
            message: "Your order has been placed successfully.",
            order: result,
        });
    }
    catch (error) {
        if (error instanceof CheckoutError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Checkout error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to place your order. Please try again.",
        });
    }
};
