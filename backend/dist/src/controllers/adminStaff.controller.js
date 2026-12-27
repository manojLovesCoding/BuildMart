import bcrypt from "bcryptjs";
import { z } from "zod";
import { UserRole } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
const staffRoles = [UserRole.MANAGER, UserRole.EMPLOYEE];
const getStaffId = (req) => {
    const id = req.params.id;
    return typeof id === "string" && id.trim() ? id.trim() : null;
};
const phoneSchema = z.preprocess((value) => {
    if (typeof value === "string" && value.trim() === "") {
        return null;
    }
    return value;
}, z.string().trim().max(30, "Phone number is too long").nullable().optional());
const createStaffSchema = z
    .object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(8).max(72),
    phone: phoneSchema,
    role: z.enum(["MANAGER", "EMPLOYEE"]),
})
    .strict();
const updateStaffSchema = z
    .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().toLowerCase().optional(),
    password: z.string().min(8).max(72).optional(),
    phone: phoneSchema,
    role: z.enum(["MANAGER", "EMPLOYEE"]).optional(),
})
    .strict()
    .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");
const listStaffSchema = z.object({
    search: z.string().trim().max(100).optional(),
    role: z.enum(["ALL", "MANAGER", "EMPLOYEE"]).default("ALL"),
    status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),
    sort: z
        .enum(["NEWEST", "OLDEST", "NAME_ASC", "NAME_DESC", "ROLE_ASC"])
        .default("NEWEST"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});
const statusSchema = z
    .object({
    isActive: z.boolean(),
})
    .strict();
const isUniqueConstraintError = (error) => {
    return (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002");
};
const staffSelect = {
    id: true,
    name: true,
    email: true,
    phone: true,
    role: true,
    isActive: true,
    createdAt: true,
    updatedAt: true,
};
// GET /api/admin/staff
export const getAdminStaff = async (req, res) => {
    try {
        const validation = listStaffSchema.safeParse(req.query);
        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid staff filters",
                errors: validation.error.flatten().fieldErrors,
            });
        }
        const { search, role, status, sort, page, limit } = validation.data;
        const where = {
            role: {
                in: role === "ALL" ? [...staffRoles] : [role],
            },
            ...(status !== "ALL" ? { isActive: status === "ACTIVE" } : {}),
            ...(search
                ? {
                    OR: [
                        { name: { contains: search, mode: "insensitive" } },
                        { email: { contains: search, mode: "insensitive" } },
                        { phone: { contains: search, mode: "insensitive" } },
                    ],
                }
                : {}),
        };
        const orderBy = sort === "OLDEST"
            ? { createdAt: "asc" }
            : sort === "NAME_ASC"
                ? { name: "asc" }
                : sort === "NAME_DESC"
                    ? { name: "desc" }
                    : sort === "ROLE_ASC"
                        ? [{ role: "asc" }, { name: "asc" }]
                        : { createdAt: "desc" };
        const [staff, total] = await Promise.all([
            prisma.user.findMany({
                where,
                select: staffSelect,
                orderBy,
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.user.count({ where }),
        ]);
        return res.status(200).json({
            success: true,
            staff,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
    catch (error) {
        console.error("Get admin staff error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch staff members.",
        });
    }
};
// GET /api/admin/staff/:id
export const getAdminStaffById = async (req, res) => {
    try {
        const staffId = getStaffId(req);
        if (!staffId) {
            return res.status(400).json({
                success: false,
                message: "Invalid staff ID.",
            });
        }
        const staff = await prisma.user.findFirst({
            where: {
                id: staffId,
                role: { in: [...staffRoles] },
            },
            select: staffSelect,
        });
        if (!staff) {
            return res.status(404).json({
                success: false,
                message: "Staff member not found.",
            });
        }
        return res.status(200).json({
            success: true,
            staff,
        });
    }
    catch (error) {
        console.error("Get admin staff details error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch staff details.",
        });
    }
};
// POST /api/admin/staff
export const createAdminStaff = async (req, res) => {
    try {
        const validation = createStaffSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten().fieldErrors,
            });
        }
        const { name, email, password, phone, role } = validation.data;
        const existingUser = await prisma.user.findUnique({
            where: { email },
            select: { id: true },
        });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists.",
            });
        }
        const hashedPassword = await bcrypt.hash(password, 12);
        const staff = await prisma.user.create({
            data: {
                name,
                email,
                password: hashedPassword,
                phone: phone || null,
                role,
                isActive: true,
            },
            select: staffSelect,
        });
        return res.status(201).json({
            success: true,
            message: "Staff member created successfully.",
            staff,
        });
    }
    catch (error) {
        if (isUniqueConstraintError(error)) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists.",
            });
        }
        console.error("Create admin staff error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to create staff member.",
        });
    }
};
// PATCH /api/admin/staff/:id
export const updateAdminStaff = async (req, res) => {
    try {
        const staffId = getStaffId(req);
        if (!staffId) {
            return res.status(400).json({
                success: false,
                message: "Invalid staff ID.",
            });
        }
        const validation = updateStaffSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.flatten().fieldErrors,
            });
        }
        const { password, ...otherFields } = validation.data;
        const data = {
            ...otherFields,
            ...(password ? { password: await bcrypt.hash(password, 12) } : {}),
        };
        const result = await prisma.user.updateMany({
            where: {
                id: staffId,
                role: { in: [...staffRoles] },
            },
            data,
        });
        if (result.count === 0) {
            return res.status(404).json({
                success: false,
                message: "Staff member not found.",
            });
        }
        const staff = await prisma.user.findUnique({
            where: { id: staffId },
            select: staffSelect,
        });
        return res.status(200).json({
            success: true,
            message: "Staff member updated successfully.",
            staff,
        });
    }
    catch (error) {
        if (isUniqueConstraintError(error)) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists.",
            });
        }
        console.error("Update admin staff error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to update staff member.",
        });
    }
};
// PATCH /api/admin/staff/:id/status
export const updateAdminStaffStatus = async (req, res) => {
    try {
        const staffId = getStaffId(req);
        if (!staffId) {
            return res.status(400).json({
                success: false,
                message: "Invalid staff ID.",
            });
        }
        const validation = statusSchema.safeParse(req.body);
        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "A valid isActive value is required.",
                errors: validation.error.flatten().fieldErrors,
            });
        }
        const existingStaff = await prisma.user.findFirst({
            where: {
                id: staffId,
                role: { in: [...staffRoles] },
            },
            select: {
                id: true,
                isActive: true,
            },
        });
        if (!existingStaff) {
            return res.status(404).json({
                success: false,
                message: "Staff member not found.",
            });
        }
        if (existingStaff.isActive === validation.data.isActive) {
            return res.status(200).json({
                success: true,
                message: validation.data.isActive
                    ? "Staff member is already active."
                    : "Staff member is already inactive.",
            });
        }
        const staff = await prisma.user.update({
            where: { id: staffId },
            data: { isActive: validation.data.isActive },
            select: staffSelect,
        });
        return res.status(200).json({
            success: true,
            message: staff.isActive
                ? "Staff member activated successfully."
                : "Staff member deactivated successfully.",
            staff,
        });
    }
    catch (error) {
        console.error("Update staff status error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to update staff status.",
        });
    }
};
