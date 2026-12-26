import { Router } from "express";
import {
  createAdminPurchase,
  getAdminPurchaseById,
  getAdminPurchases,
  receiveAdminPurchase,
  updateAdminPurchase,
  updateAdminPurchaseStatus,
} from "../controllers/adminPurchase.controller.js";
import { protect, authorizeRoles } from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

router.get("/", getAdminPurchases);
router.get("/:id", getAdminPurchaseById);
router.post("/", createAdminPurchase);
router.patch("/:id/status", updateAdminPurchaseStatus);
router.patch("/:id/receive", receiveAdminPurchase);
router.patch("/:id", updateAdminPurchase);

export default router;
