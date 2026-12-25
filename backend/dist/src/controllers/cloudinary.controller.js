import cloudinary from "../config/cloudinary.js";
export const generateUploadSignature = async (req, res) => {
    try {
        const timestamp = Math.floor(Date.now() / 1000);
        const folder = "buildmart/products";
        const signature = cloudinary.utils.api_sign_request({
            timestamp,
            folder,
        }, process.env.CLOUDINARY_API_SECRET);
        return res.status(200).json({
            success: true,
            message: "Cloudinary upload signature generated successfully.",
            signature,
            timestamp,
            folder,
            cloudName: process.env.CLOUDINARY_CLOUD_NAME,
            apiKey: process.env.CLOUDINARY_API_KEY,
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
