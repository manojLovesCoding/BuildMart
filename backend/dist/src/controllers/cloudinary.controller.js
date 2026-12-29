import cloudinary from "../config/cloudinary.js";
import { env } from "../config/env.js";
export const generateUploadSignature = async (req, res) => {
    try {
        const cloudName = env.CLOUDINARY_CLOUD_NAME;
        const apiKey = env.CLOUDINARY_API_KEY;
        const apiSecret = env.CLOUDINARY_API_SECRET;
        if (!cloudName || !apiKey || !apiSecret) {
            return res.status(503).json({
                success: false,
                message: "Cloudinary is not configured. Please contact the administrator.",
            });
        }
        const timestamp = Math.floor(Date.now() / 1000);
        const folder = "buildmart/products";
        const signature = cloudinary.utils.api_sign_request({
            timestamp,
            folder,
        }, apiSecret);
        return res.status(200).json({
            success: true,
            message: "Cloudinary upload signature generated successfully.",
            signature,
            timestamp,
            folder,
            cloudName,
            apiKey,
        });
    }
    catch (error) {
        console.error("Cloudinary signature error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to generate Cloudinary upload signature.",
        });
    }
};
