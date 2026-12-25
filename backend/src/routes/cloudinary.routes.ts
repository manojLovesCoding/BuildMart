
import { Router } from "express";
import { generateUploadSignature } from "../controllers/cloudinary.controller.js";
import { authorizeRoles, protect } from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

router.post("/signature", generateUploadSignature);

export default router;
