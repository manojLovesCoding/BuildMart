
import { Router } from "express";
import {
  getEmployeeOrders,
  getEmployeeOrderById,
  updateEmployeeOrderStatus,
} from "../../controllers/employee/employeeOrder.controller.js";
import {
  authorizeRoles,
  protect,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.EMPLOYEE));

router.get("/", getEmployeeOrders);
router.get("/:id", getEmployeeOrderById);
router.patch("/:id/status", updateEmployeeOrderStatus);

export default router;
