
import { Router } from "express";
import { createCheckout } from "../controllers/checkout.controller.js";
import {
  protect,
  authorizeRoles,
} from "../middleware/auth.middleware.js";

const router = Router();

router.use(protect, authorizeRoles("CUSTOMER"));

router.post("/", createCheckout);

export default router;
