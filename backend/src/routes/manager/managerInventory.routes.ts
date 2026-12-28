
import { Router } from "express";
import {
  adjustManagerInventory,
  getManagerInventory,
  getManagerInventoryMovements,
  getManagerInventorySummary,
  getManagerInventoryByProductId,
  updateManagerInventoryMinStock,
} from "../../controllers/manager/managerInventory.controller.js";
import {
  authorizeRoles,
  protect,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.MANAGER));

// Keep static routes before /:productId.
router.get("/summary", getManagerInventorySummary);
router.get("/", getManagerInventory);

router.get("/:productId/movements", getManagerInventoryMovements);
router.get("/:productId", getManagerInventoryByProductId);

router.patch("/:productId/adjust", adjustManagerInventory);
router.patch("/:productId/min-stock", updateManagerInventoryMinStock);

export default router;
