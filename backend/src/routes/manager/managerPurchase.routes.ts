
import { Router } from "express";
import {
  createManagerPurchase,
  getManagerPurchaseById,
  getManagerPurchases,
  receiveManagerPurchase,
  updateManagerPurchase,
  updateManagerPurchaseStatus,
} from "../../controllers/manager/managerPurchase.controller.js";
import {
  protect,
  authorizeRoles,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.MANAGER));

router.get("/", getManagerPurchases);
router.get("/:id", getManagerPurchaseById);
router.post("/", createManagerPurchase);
router.patch("/:id/status", updateManagerPurchaseStatus);
router.patch("/:id/receive", receiveManagerPurchase);
router.patch("/:id", updateManagerPurchase);

export default router;
