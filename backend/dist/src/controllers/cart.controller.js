import prisma from "../config/prisma.js";
class CartError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "CartError";
        this.statusCode = statusCode;
    }
}
const roundMoney = (value) => {
    return Number(value.toFixed(2));
};
const getParam = (value) => {
    return Array.isArray(value) ? value[0] : value || "";
};
const getPositiveNumber = (value) => {
    if (value === undefined ||
        value === null ||
        value === "" ||
        typeof value === "boolean") {
        return null;
    }
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) {
        return null;
    }
    return number;
};
const validateQuantity = (quantity) => {
    if (quantity === null || quantity > 999999) {
        throw new CartError("Please provide a valid quantity.");
    }
    if (Math.round(quantity * 1000) !== quantity * 1000) {
        throw new CartError("Quantity can have a maximum of 3 decimal places.");
    }
    return quantity;
};
// Fetch or create the customer's cart.
const getCart = async (userId) => {
    const cart = await prisma.cart.upsert({
        where: { userId },
        create: { userId },
        update: {},
        include: {
            items: {
                include: {
                    product: {
                        select: {
                            id: true,
                            name: true,
                            slug: true,
                            sku: true,
                            brand: true,
                            pricingType: true,
                            unit: true,
                            price: true,
                            isActive: true,
                            images: {
                                select: {
                                    id: true,
                                    imageUrl: true,
                                    altText: true,
                                    isPrimary: true,
                                },
                                orderBy: [
                                    { isPrimary: "desc" },
                                    { createdAt: "asc" },
                                ],
                            },
                            inventory: {
                                select: {
                                    quantity: true,
                                },
                            },
                        },
                    },
                },
                orderBy: { createdAt: "asc" },
            },
        },
    });
    const items = cart.items.map((item) => {
        const quantity = Number(item.quantity);
        const width = item.width === null ? null : Number(item.width);
        const height = item.height === null ? null : Number(item.height);
        const areaPerUnit = width !== null && height !== null
            ? (width * height) / 144
            : null;
        const totalArea = areaPerUnit !== null
            ? areaPerUnit * quantity
            : null;
        const unitPrice = Number(item.product.price);
        const subtotal = roundMoney(unitPrice *
            (totalArea !== null ? totalArea : quantity));
        return {
            id: item.id,
            productId: item.productId,
            quantity,
            width,
            height,
            areaPerUnit: areaPerUnit === null
                ? null
                : Number(areaPerUnit.toFixed(3)),
            totalArea: totalArea === null
                ? null
                : Number(totalArea.toFixed(3)),
            unitPrice,
            subtotal,
            product: {
                ...item.product,
                price: unitPrice,
                inventory: item.product.inventory
                    ? {
                        quantity: Number(item.product.inventory.quantity),
                    }
                    : null,
            },
        };
    });
    const subtotal = items.reduce((total, item) => total + item.subtotal, 0);
    return {
        id: cart.id,
        items,
        itemCount: items.length,
        totalQuantity: items.reduce((total, item) => total + item.quantity, 0),
        subtotal: roundMoney(subtotal),
    };
};
// Validate stock for all cart items belonging to the same product.
const validateStock = async (tx, cartId, product, targetItemId, targetQuantity, width, height) => {
    if (!product.inventory) {
        throw new CartError("Inventory is not available for this product.");
    }
    const existingItems = await tx.cartItem.findMany({
        where: {
            cartId,
            productId: product.id,
        },
        select: {
            id: true,
            quantity: true,
            width: true,
            height: true,
        },
    });
    let requiredStock = 0;
    for (const item of existingItems) {
        if (item.id === targetItemId) {
            continue;
        }
        const quantity = Number(item.quantity);
        if (product.pricingType === "AREA") {
            if (item.width === null || item.height === null) {
                continue;
            }
            const area = (Number(item.width) * Number(item.height)) / 144;
            requiredStock += area * quantity;
        }
        else {
            requiredStock += quantity;
        }
    }
    if (product.pricingType === "AREA") {
        if (width === null || height === null) {
            throw new CartError("Width and height are required for area-priced products.");
        }
        const areaPerUnit = (width * height) / 144;
        requiredStock += areaPerUnit * targetQuantity;
    }
    else {
        requiredStock += targetQuantity;
    }
    const availableStock = Number(product.inventory.quantity);
    if (requiredStock > availableStock) {
        throw new CartError(`Insufficient stock. Available stock: ${availableStock}.`);
    }
};
// GET /api/cart
export const getMyCart = async (req, res) => {
    try {
        const cart = await getCart(req.user.id);
        return res.status(200).json({
            success: true,
            message: "Cart fetched successfully",
            cart,
        });
    }
    catch (error) {
        console.error("Get cart error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch cart",
        });
    }
};
// POST /api/cart/items
export const addToCart = async (req, res) => {
    try {
        const productId = typeof req.body.productId === "string"
            ? req.body.productId.trim()
            : "";
        const rawQuantity = req.body.quantity;
        const rawWidth = req.body.width;
        const rawHeight = req.body.height;
        const quantity = validateQuantity(getPositiveNumber(rawQuantity));
        const width = getPositiveNumber(rawWidth);
        const height = getPositiveNumber(rawHeight);
        if (!productId) {
            throw new CartError("Product ID is required.");
        }
        // Reject malformed dimensions instead of treating them as absent.
        if ((rawWidth !== undefined &&
            rawWidth !== null &&
            rawWidth !== "" &&
            width === null) ||
            (rawHeight !== undefined &&
                rawHeight !== null &&
                rawHeight !== "" &&
                height === null)) {
            throw new CartError("Please provide valid dimensions.");
        }
        if ((width !== null && width > 100000) ||
            (height !== null && height > 100000)) {
            throw new CartError("Please provide valid dimensions.");
        }
        await prisma.$transaction(async (tx) => {
            const userCart = await tx.cart.upsert({
                where: { userId: req.user.id },
                create: { userId: req.user.id },
                update: {},
            });
            const product = await tx.product.findFirst({
                where: {
                    id: productId,
                    isActive: true,
                    category: {
                        isActive: true,
                    },
                },
                select: {
                    id: true,
                    pricingType: true,
                    inventory: {
                        select: {
                            quantity: true,
                        },
                    },
                },
            });
            if (!product) {
                throw new CartError("Product not found or unavailable.", 404);
            }
            if (product.pricingType === "AREA") {
                if (width === null || height === null) {
                    throw new CartError("Width and height are required for this product.");
                }
            }
            else if (width !== null || height !== null) {
                throw new CartError("Dimensions are not required for this product.");
            }
            const existingItem = await tx.cartItem.findFirst({
                where: {
                    cartId: userCart.id,
                    productId: product.id,
                    width,
                    height,
                },
            });
            const newQuantity = Number(existingItem?.quantity ?? 0) + quantity;
            await validateStock(tx, userCart.id, product, existingItem?.id ?? null, newQuantity, width, height);
            if (existingItem) {
                await tx.cartItem.update({
                    where: { id: existingItem.id },
                    data: {
                        quantity: newQuantity,
                    },
                });
            }
            else {
                await tx.cartItem.create({
                    data: {
                        cartId: userCart.id,
                        productId: product.id,
                        quantity,
                        width,
                        height,
                    },
                });
            }
        });
        const updatedCart = await getCart(req.user.id);
        return res.status(200).json({
            success: true,
            message: "Product added to cart successfully",
            cart: updatedCart,
        });
    }
    catch (error) {
        if (error instanceof CartError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Add to cart error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to add product to cart",
        });
    }
};
// PATCH /api/cart/items/:itemId
export const updateCartItem = async (req, res) => {
    try {
        const itemId = getParam(req.params.itemId);
        const quantity = validateQuantity(getPositiveNumber(req.body.quantity));
        if (!itemId) {
            throw new CartError("Cart item ID is required.");
        }
        await prisma.$transaction(async (tx) => {
            const item = await tx.cartItem.findFirst({
                where: {
                    id: itemId,
                    cart: {
                        userId: req.user.id,
                    },
                },
                include: {
                    product: {
                        select: {
                            id: true,
                            pricingType: true,
                            inventory: {
                                select: {
                                    quantity: true,
                                },
                            },
                        },
                    },
                },
            });
            if (!item) {
                throw new CartError("Cart item not found.", 404);
            }
            const width = item.width === null ? null : Number(item.width);
            const height = item.height === null ? null : Number(item.height);
            const userCart = await tx.cart.findUnique({
                where: { userId: req.user.id },
                select: { id: true },
            });
            if (!userCart) {
                throw new CartError("Cart not found.", 404);
            }
            await validateStock(tx, userCart.id, item.product, item.id, quantity, width, height);
            await tx.cartItem.update({
                where: { id: item.id },
                data: { quantity },
            });
        });
        const updatedCart = await getCart(req.user.id);
        return res.status(200).json({
            success: true,
            message: "Cart item updated successfully",
            cart: updatedCart,
        });
    }
    catch (error) {
        if (error instanceof CartError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Update cart item error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update cart item",
        });
    }
};
// DELETE /api/cart/items/:itemId
export const removeCartItem = async (req, res) => {
    try {
        const itemId = getParam(req.params.itemId);
        if (!itemId) {
            throw new CartError("Cart item ID is required.");
        }
        const result = await prisma.cartItem.deleteMany({
            where: {
                id: itemId,
                cart: {
                    userId: req.user.id,
                },
            },
        });
        if (result.count === 0) {
            throw new CartError("Cart item not found.", 404);
        }
        const updatedCart = await getCart(req.user.id);
        return res.status(200).json({
            success: true,
            message: "Cart item removed successfully",
            cart: updatedCart,
        });
    }
    catch (error) {
        if (error instanceof CartError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Remove cart item error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to remove cart item",
        });
    }
};
// DELETE /api/cart
export const clearCart = async (req, res) => {
    try {
        const cart = await prisma.cart.findUnique({
            where: { userId: req.user.id },
            select: { id: true },
        });
        if (cart) {
            await prisma.cartItem.deleteMany({
                where: { cartId: cart.id },
            });
        }
        return res.status(200).json({
            success: true,
            message: "Cart cleared successfully",
            cart: {
                id: cart?.id ?? null,
                items: [],
                itemCount: 0,
                totalQuantity: 0,
                subtotal: 0,
            },
        });
    }
    catch (error) {
        console.error("Clear cart error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to clear cart",
        });
    }
};
