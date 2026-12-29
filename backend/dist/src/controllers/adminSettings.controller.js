import { Prisma } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
const SETTINGS_ID = "default";
const ALLOWED_FIELDS = [
    "storeName",
    "businessName",
    "email",
    "phone",
    "addressLine",
    "city",
    "state",
    "postalCode",
    "country",
    "gstin",
    "gstRate",
    "deliveryCharge",
    "allowHomeDelivery",
    "allowStorePickup",
    "isStoreOpen",
    "currency",
    "timezone",
];
class SettingsError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "SettingsError";
        this.statusCode = statusCode;
    }
}
const nullableStringFields = [
    "businessName",
    "email",
    "phone",
    "addressLine",
    "city",
    "state",
    "postalCode",
    "gstin",
];
const requiredStringFields = [
    "storeName",
    "country",
    "currency",
    "timezone",
];
const booleanFields = [
    "allowHomeDelivery",
    "allowStorePickup",
    "isStoreOpen",
];
const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const isValidPhone = (value) => /^\+?[0-9\s()-]{7,20}$/.test(value) &&
    value.replace(/\D/g, "").length >= 7 &&
    value.replace(/\D/g, "").length <= 15;
const isValidGstin = (value) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value);
const validateSettingsBody = (body) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new SettingsError("Request body must be a valid object.");
    }
    const input = body;
    const keys = Object.keys(input);
    if (keys.length === 0) {
        throw new SettingsError("Provide at least one setting to update.");
    }
    const unknownFields = keys.filter((key) => !ALLOWED_FIELDS.includes(key));
    if (unknownFields.length > 0) {
        throw new SettingsError(`Unknown settings fields: ${unknownFields.join(", ")}.`);
    }
    const data = {};
    for (const field of requiredStringFields) {
        if (!(field in input))
            continue;
        const value = input[field];
        if (typeof value !== "string" ||
            value.trim().length === 0 ||
            value.trim().length > 150) {
            throw new SettingsError(`${field} must be a non-empty string of at most 150 characters.`);
        }
        const normalized = value.trim();
        if (field === "currency" && !/^[A-Z]{3}$/.test(normalized)) {
            throw new SettingsError("Currency must be a valid three-letter uppercase currency code.");
        }
        data[field] = normalized;
    }
    for (const field of nullableStringFields) {
        if (!(field in input))
            continue;
        const value = input[field];
        if (value === null || value === "") {
            data[field] = null;
            continue;
        }
        if (typeof value !== "string" || value.trim().length > 255) {
            throw new SettingsError(`${field} must be a string of at most 255 characters or null.`);
        }
        const normalized = value.trim();
        if (field === "email" && !isValidEmail(normalized)) {
            throw new SettingsError("Please provide a valid store email address.");
        }
        if (field === "phone" && !isValidPhone(normalized)) {
            throw new SettingsError("Please provide a valid store phone number.");
        }
        if (field === "gstin" &&
            normalized !== "" &&
            !isValidGstin(normalized.toUpperCase())) {
            throw new SettingsError("Please provide a valid GSTIN.");
        }
        data[field] =
            field === "gstin" ? normalized.toUpperCase() : normalized || null;
    }
    for (const field of booleanFields) {
        if (!(field in input))
            continue;
        const value = input[field];
        if (typeof value !== "boolean") {
            throw new SettingsError(`${field} must be true or false.`);
        }
        data[field] = value;
    }
    if ("gstRate" in input) {
        const value = input.gstRate;
        if (typeof value !== "number" ||
            !Number.isFinite(value) ||
            value < 0 ||
            value > 100 ||
            Math.round(value * 100) !== value * 100) {
            throw new SettingsError("GST rate must be between 0 and 100, with at most two decimal places.");
        }
        data.gstRate = value;
    }
    if ("deliveryCharge" in input) {
        const value = input.deliveryCharge;
        if (typeof value !== "number" ||
            !Number.isFinite(value) ||
            value < 0 ||
            value > 9999999999.99 ||
            Math.round(value * 100) !== value * 100) {
            throw new SettingsError("Delivery charge must be a non-negative amount with at most two decimal places.");
        }
        data.deliveryCharge = value;
    }
    return data;
};
// GET /api/admin/settings
export const getAdminSettings = async (_req, res, next) => {
    try {
        const settings = await prisma.storeSettings.upsert({
            where: {
                id: SETTINGS_ID,
            },
            update: {},
            create: {
                id: SETTINGS_ID,
            },
        });
        return res.status(200).json({
            success: true,
            settings,
        });
    }
    catch (error) {
        return next(error);
    }
};
// PATCH /api/admin/settings
export const updateAdminSettings = async (req, res, next) => {
    try {
        const data = validateSettingsBody(req.body);
        const settings = await prisma.$transaction(async (tx) => {
            // Ensure the singleton settings row exists.
            await tx.storeSettings.upsert({
                where: {
                    id: SETTINGS_ID,
                },
                update: {},
                create: {
                    id: SETTINGS_ID,
                },
            });
            // Serialize settings updates to prevent concurrent fulfillment
            // changes from bypassing the at-least-one-method constraint.
            await tx.$queryRaw `
          SELECT id
          FROM "StoreSettings"
          WHERE id = ${SETTINGS_ID}
          FOR UPDATE
        `;
            const currentSettings = await tx.storeSettings.findUniqueOrThrow({
                where: {
                    id: SETTINGS_ID,
                },
            });
            const allowHomeDelivery = data.allowHomeDelivery ?? currentSettings.allowHomeDelivery;
            const allowStorePickup = data.allowStorePickup ?? currentSettings.allowStorePickup;
            if (!allowHomeDelivery && !allowStorePickup) {
                throw new SettingsError("At least one fulfillment method must remain enabled.");
            }
            return tx.storeSettings.update({
                where: {
                    id: SETTINGS_ID,
                },
                data,
            });
        }, {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            maxWait: 5000,
            timeout: 10000,
        });
        return res.status(200).json({
            success: true,
            message: "Store settings updated successfully.",
            settings,
        });
    }
    catch (error) {
        if (error instanceof SettingsError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        return next(error);
    }
};
