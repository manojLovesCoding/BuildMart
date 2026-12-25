import { Router } from "express";
import {
  getAdminOrders,
  getAdminOrderById,
  updateAdminOrderStatus,
} from "../controllers/adminOrder.controller.js";
import { authorizeRoles, protect } from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

// All admin order routes require ADMIN authentication.
router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

router.get("/", getAdminOrders);
router.get("/:id", getAdminOrderById);
router.patch("/:id/status", updateAdminOrderStatus);

export default router;
