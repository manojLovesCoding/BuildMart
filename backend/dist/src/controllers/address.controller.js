import { z } from "zod";
import prisma from "../config/prisma.js";
// Safely get address ID from Express route parameters.
// Express 5 types req.params.id as string | string[].
const getAddressId = (req) => {
    const id = req.params.id;
    if (Array.isArray(id)) {
        return id[0] ?? null;
    }
    return id ?? null;
};
// Address validation schema
const addressSchema = z.object({
    fullName: z.string().trim().min(2, "Full name is required"),
    phone: z.string().trim().min(10, "Enter a valid phone number"),
    addressLine: z.string().trim().min(5, "Address is required"),
    city: z.string().trim().min(2, "City is required"),
    state: z.string().trim().min(2, "State is required"),
    postalCode: z.string().trim().min(4, "Postal code is required"),
    country: z.string().trim().optional(),
    isDefault: z.boolean().optional(),
});
// GET /api/addresses
// Get all addresses belonging to the logged-in customer.
export const getAddresses = async (req, res) => {
    try {
        const addresses = await prisma.address.findMany({
            where: {
                userId: req.user.id,
            },
            orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        });
        return res.status(200).json({
            success: true,
            addresses,
        });
    }
    catch (error) {
        console.error("Get addresses error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch addresses",
        });
    }
};
// POST /api/addresses
// Create a new address.
export const createAddress = async (req, res) => {
    try {
        const validation = addressSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: validation.error.issues[0]?.message || "Invalid address details",
            });
        }
        const userId = req.user.id;
        const data = validation.data;
        const addressCount = await prisma.address.count({
            where: { userId },
        });
        const shouldBeDefault = data.isDefault === true || addressCount === 0;
        const address = await prisma.$transaction(async (tx) => {
            if (shouldBeDefault) {
                await tx.address.updateMany({
                    where: { userId },
                    data: { isDefault: false },
                });
            }
            return tx.address.create({
                data: {
                    userId,
                    fullName: data.fullName,
                    phone: data.phone,
                    addressLine: data.addressLine,
                    city: data.city,
                    state: data.state,
                    postalCode: data.postalCode,
                    country: data.country || "India",
                    isDefault: shouldBeDefault,
                },
            });
        });
        return res.status(201).json({
            success: true,
            message: "Address added successfully",
            address,
        });
    }
    catch (error) {
        console.error("Create address error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to add address",
        });
    }
};
// PUT /api/addresses/:id
// Update an existing address belonging to the logged-in customer.
export const updateAddress = async (req, res) => {
    try {
        const addressId = getAddressId(req);
        if (!addressId) {
            return res.status(400).json({
                success: false,
                message: "Invalid address ID",
            });
        }
        const validation = addressSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: validation.error.issues[0]?.message || "Invalid address details",
            });
        }
        const userId = req.user.id;
        const data = validation.data;
        const existingAddress = await prisma.address.findFirst({
            where: {
                id: addressId,
                userId,
            },
        });
        if (!existingAddress) {
            return res.status(404).json({
                success: false,
                message: "Address not found",
            });
        }
        const updatedAddress = await prisma.$transaction(async (tx) => {
            if (data.isDefault === true) {
                await tx.address.updateMany({
                    where: { userId },
                    data: { isDefault: false },
                });
            }
            return tx.address.update({
                where: { id: addressId },
                data: {
                    fullName: data.fullName,
                    phone: data.phone,
                    addressLine: data.addressLine,
                    city: data.city,
                    state: data.state,
                    postalCode: data.postalCode,
                    country: data.country ?? existingAddress.country,
                    isDefault: data.isDefault ?? existingAddress.isDefault,
                },
            });
        });
        return res.status(200).json({
            success: true,
            message: "Address updated successfully",
            address: updatedAddress,
        });
    }
    catch (error) {
        console.error("Update address error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update address",
        });
    }
};
// PATCH /api/addresses/:id/default
// Set an address as the customer's default address.
export const setDefaultAddress = async (req, res) => {
    try {
        const addressId = getAddressId(req);
        if (!addressId) {
            return res.status(400).json({
                success: false,
                message: "Invalid address ID",
            });
        }
        const userId = req.user.id;
        const existingAddress = await prisma.address.findFirst({
            where: {
                id: addressId,
                userId,
            },
        });
        if (!existingAddress) {
            return res.status(404).json({
                success: false,
                message: "Address not found",
            });
        }
        const address = await prisma.$transaction(async (tx) => {
            await tx.address.updateMany({
                where: { userId },
                data: { isDefault: false },
            });
            return tx.address.update({
                where: { id: addressId },
                data: { isDefault: true },
            });
        });
        return res.status(200).json({
            success: true,
            message: "Default address updated successfully",
            address,
        });
    }
    catch (error) {
        console.error("Set default address error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to set default address",
        });
    }
};
// DELETE /api/addresses/:id
// Delete an address belonging to the logged-in customer.
export const deleteAddress = async (req, res) => {
    try {
        const addressId = getAddressId(req);
        if (!addressId) {
            return res.status(400).json({
                success: false,
                message: "Invalid address ID",
            });
        }
        const userId = req.user.id;
        const existingAddress = await prisma.address.findFirst({
            where: {
                id: addressId,
                userId,
            },
        });
        if (!existingAddress) {
            return res.status(404).json({
                success: false,
                message: "Address not found",
            });
        }
        await prisma.$transaction(async (tx) => {
            await tx.address.delete({
                where: { id: addressId },
            });
            if (existingAddress.isDefault) {
                const nextAddress = await tx.address.findFirst({
                    where: { userId },
                    orderBy: { createdAt: "desc" },
                });
                if (nextAddress) {
                    await tx.address.update({
                        where: { id: nextAddress.id },
                        data: { isDefault: true },
                    });
                }
            }
        });
        return res.status(200).json({
            success: true,
            message: "Address deleted successfully",
        });
    }
    catch (error) {
        console.error("Delete address error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete address",
        });
    }
};
