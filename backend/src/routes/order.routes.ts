
import { Router } from "express";
import {
  getMyOrders,
  getMyOrderById,
  cancelMyOrder,
} from "../controllers/order.controller.js";
import {
  protect,
  authorizeRoles,
} from "../middleware/auth.middleware.js";

const router = Router();

// All order routes require customer authentication.
router.use(protect);
router.use(authorizeRoles("CUSTOMER"));

// GET /api/orders
router.get("/", getMyOrders);

// POST /api/orders/:id/cancel
router.post("/:id/cancel", cancelMyOrder);

// GET /api/orders/:id
router.get("/:id", getMyOrderById);

export default router;
