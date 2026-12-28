
import { Router } from "express";
import {
  getEmployeeInventory,
  getEmployeeInventoryByProductId,
  getEmployeeInventoryMovements,
  getEmployeeInventorySummary,
} from "../../controllers/employee/employeeInventory.controller.js";
import {
  authorizeRoles,
  protect,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.EMPLOYEE));

// Keep static routes before /:productId.
router.get("/summary", getEmployeeInventorySummary);
router.get("/", getEmployeeInventory);

router.get("/:productId/movements", getEmployeeInventoryMovements);
router.get("/:productId", getEmployeeInventoryByProductId);

export default router;
