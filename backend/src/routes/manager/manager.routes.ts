import { Router } from "express";
import { getManagerDashboard } from "../../controllers/manager/managerDashboard.controller.js";
import { authorizeRoles, protect } from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.MANAGER));

router.get("/dashboard", getManagerDashboard);

export default router;
