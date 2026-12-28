import { Router } from "express";
import {
  getManagerOrders,
  getManagerOrderById,
  updateManagerOrderStatus,
} from "../../controllers/manager/managerOrder.controller.js";
import { authorizeRoles, protect } from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.MANAGER));

router.get("/", getManagerOrders);
router.get("/:id", getManagerOrderById);
router.patch("/:id/status", updateManagerOrderStatus);

export default router;
