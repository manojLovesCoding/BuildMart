import { Router } from "express";
import {
  adjustInventory,
  getAdminInventory,
  getAdminInventoryMovements,
  getAdminInventorySummary,
  getAdminInventoryByProductId,
  updateInventoryMinStock,
} from "../controllers/adminInventory.controller.js";
import { authorizeRoles, protect } from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

// Keep static routes before /:productId.
router.get("/summary", getAdminInventorySummary);
router.get("/", getAdminInventory);

router.get("/:productId/movements", getAdminInventoryMovements);
router.get("/:productId", getAdminInventoryByProductId);

router.patch("/:productId/adjust", adjustInventory);
router.patch("/:productId/min-stock", updateInventoryMinStock);

export default router;
