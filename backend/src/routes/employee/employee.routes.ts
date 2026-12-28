
import { Router } from "express";
import { getEmployeeDashboard } from "../../controllers/employee/employeeDashboard.controller.js";
import {
  authorizeRoles,
  protect,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.EMPLOYEE));

router.get("/dashboard", getEmployeeDashboard);

export default router;