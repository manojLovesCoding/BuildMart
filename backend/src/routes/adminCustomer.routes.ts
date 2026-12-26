
import { Router } from "express";
import {
  getAdminCustomerById,
  getAdminCustomerOrders,
  getAdminCustomers,
  updateAdminCustomerStatus,
} from "../controllers/adminCustomer.controller.js";
import { authorizeRoles, protect } from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

router.get("/", getAdminCustomers);

// Keep the specific orders route before the general customer ID route.
router.get("/:id/orders", getAdminCustomerOrders);
router.get("/:id", getAdminCustomerById);

router.patch("/:id/status", updateAdminCustomerStatus);

export default router;
