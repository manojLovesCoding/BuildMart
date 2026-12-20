
import { Router } from "express";
import {
  getMyOrders,
  getMyOrderById,
} from "../controllers/order.controller.js";
import {
  protect,
  authorizeRoles,
} from "../middleware/auth.middleware.js";

const router = Router();

// All order routes require customer authentication
router.use(protect);
router.use(authorizeRoles("CUSTOMER"));

// GET /api/orders
router.get("/", getMyOrders);

// GET /api/orders/:id
router.get("/:id", getMyOrderById);

export default router;
