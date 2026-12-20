import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";
const getJwtSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error("JWT_SECRET is not configured");
    }
    return secret;
};
// Verify login and authenticate the user
export const protect = async (req, res, next) => {
    try {
        const token = req.cookies?.buildmart_token;
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication required. Please log in.",
            });
        }
        const decoded = jwt.verify(token, getJwtSecret());
        if (!decoded.userId) {
            return res.status(401).json({
                success: false,
                message: "Invalid authentication token",
            });
        }
        // Fetch the latest account and role from the database
        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            select: {
                id: true,
                role: true,
                isActive: true,
            },
        });
        if (!user || !user.isActive) {
            return res.status(401).json({
                success: false,
                message: "User account is unavailable",
            });
        }
        req.user = {
            id: user.id,
            role: user.role,
        };
        next();
    }
    catch (error) {
        if (error instanceof jwt.JsonWebTokenError ||
            error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired authentication token",
            });
        }
        console.error("Authentication middleware error:", error);
        return res.status(500).json({
            success: false,
            message: "Authentication failed",
        });
    }
};
// Restrict routes to specific roles
export const authorizeRoles = (...roles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "You do not have permission to access this resource",
            });
        }
        next();
    };
};
