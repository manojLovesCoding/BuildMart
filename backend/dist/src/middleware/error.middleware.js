import { ZodError } from "zod";
const isErrorObject = (error) => typeof error === "object" && error !== null;
const getHttpStatus = (value) => {
    if (typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 400 &&
        value <= 599) {
        return value;
    }
    return null;
};
const errorHandler = (error, _req, res, next) => {
    if (res.headersSent) {
        next(error);
        return;
    }
    // Handle Zod validation errors.
    if (error instanceof ZodError) {
        res.status(400).json({
            success: false,
            message: "Validation failed.",
            errors: error.issues.map((issue) => ({
                path: issue.path.join("."),
                message: issue.message,
            })),
        });
        return;
    }
    // Handle known Prisma database errors.
    if (isErrorObject(error) && typeof error.code === "string") {
        const prismaStatusCodes = {
            P2000: 400,
            P2002: 409,
            P2003: 409,
            P2014: 409,
            P2024: 503,
            P2025: 404,
        };
        const statusCode = prismaStatusCodes[error.code];
        if (statusCode) {
            const messages = {
                400: "Invalid database request.",
                404: "Requested record not found.",
                409: "The requested operation conflicts with existing data.",
                503: "Database service is temporarily unavailable.",
            };
            if (statusCode >= 500) {
                console.error("Prisma database error:", error);
            }
            res.status(statusCode).json({
                success: false,
                message: messages[statusCode] ?? "Database operation failed.",
            });
            return;
        }
    }
    // Handle malformed JSON and oversized request bodies.
    if (isErrorObject(error) && error.type === "entity.parse.failed") {
        res.status(400).json({
            success: false,
            message: "Invalid JSON request body.",
        });
        return;
    }
    if (isErrorObject(error) && error.type === "entity.too.large") {
        res.status(413).json({
            success: false,
            message: "Request body is too large.",
        });
        return;
    }
    // Handle application errors with statusCode or status.
    const statusCode = isErrorObject(error)
        ? (getHttpStatus(error.statusCode) ?? getHttpStatus(error.status) ?? 500)
        : 500;
    // Only expose application error messages for client errors.
    const message = statusCode < 500 &&
        isErrorObject(error) &&
        typeof error.message === "string" &&
        error.message.trim().length > 0
        ? error.message
        : statusCode === 500
            ? "Internal server error."
            : "Request failed.";
    if (statusCode >= 500) {
        console.error("Unhandled API error:", error);
    }
    res.status(statusCode).json({
        success: false,
        message,
    });
};
export default errorHandler;
