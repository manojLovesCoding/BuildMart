import { Router } from "express";
import { getAdminDashboard } from "../controllers/admin.controller.js";
import { authorizeRoles, protect } from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

router.get("/dashboard", getAdminDashboard);

export default router;
