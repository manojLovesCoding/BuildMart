import { z } from "zod";
import prisma from "../config/prisma.js";
const updateProfileSchema = z
    .object({
    name: z
        .string()
        .trim()
        .min(2, "Name must contain at least 2 characters")
        .optional(),
    phone: z
        .string()
        .trim()
        .max(20, "Phone number cannot exceed 20 characters")
        .nullable()
        .optional(),
})
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
});
const profileSelect = {
    id: true,
    name: true,
    email: true,
    phone: true,
    role: true,
    isActive: true,
    createdAt: true,
};
// GET /api/profile
export const getProfile = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: profileSelect,
        });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "Profile not found",
            });
        }
        return res.status(200).json({
            success: true,
            user,
        });
    }
    catch (error) {
        console.error("Get profile error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch profile",
        });
    }
};
// PUT /api/profile
export const updateProfile = async (req, res) => {
    try {
        const validation = updateProfileSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten().fieldErrors,
            });
        }
        const { name, phone } = validation.data;
        const user = await prisma.user.update({
            where: { id: req.user.id },
            data: {
                ...(name !== undefined && { name }),
                ...(phone !== undefined && {
                    phone: phone === "" ? null : phone,
                }),
            },
            select: profileSelect,
        });
        return res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            user,
        });
    }
    catch (error) {
        console.error("Update profile error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to update profile",
        });
    }
};
