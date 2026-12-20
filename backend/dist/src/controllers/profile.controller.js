import { z } from "zod";
import prisma from "../config/prisma.js";
const updateProfileSchema = z
    .object({
    name: z.string().trim().min(2).optional(),
    email: z.string().trim().email().toLowerCase().optional(),
    phone: z.string().trim().nullable().optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
});
// GET /api/profile
export const getProfile = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
                isActive: true,
                createdAt: true,
            },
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
        const user = await prisma.user.update({
            where: { id: req.user.id },
            data: validation.data,
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
                isActive: true,
                createdAt: true,
            },
        });
        return res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            user,
        });
    }
    catch (error) {
        // Prisma unique constraint error: duplicate email
        if (typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "P2002") {
            return res.status(409).json({
                success: false,
                message: "This email address is already registered",
            });
        }
        console.error("Update profile error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to update profile",
        });
    }
};
