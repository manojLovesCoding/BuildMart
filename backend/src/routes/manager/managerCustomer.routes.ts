
import { Router } from "express";
import {
  getManagerCustomerById,
  getManagerCustomerOrders,
  getManagerCustomers,
  updateManagerCustomerStatus,
} from "../../controllers/manager/managerCustomer.controller.js";
import {
  authorizeRoles,
  protect,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.MANAGER));

router.get("/", getManagerCustomers);

// Keep the specific orders route before the general customer ID route.
router.get("/:id/orders", getManagerCustomerOrders);
router.get("/:id", getManagerCustomerById);

router.patch("/:id/status", updateManagerCustomerStatus);

export default router;