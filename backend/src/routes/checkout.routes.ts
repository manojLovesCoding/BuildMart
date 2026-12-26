import { Router } from "express";
import {
  createCheckout,
  getCheckoutSettings,
} from "../controllers/checkout.controller.js";
import { verifyRazorpayPayment } from "../controllers/payment.controller.js";
import { protect, authorizeRoles } from "../middleware/auth.middleware.js";

const router = Router();

router.use(protect, authorizeRoles("CUSTOMER"));

router.get("/settings", getCheckoutSettings);
router.post("/", createCheckout);
router.post("/verify-payment", verifyRazorpayPayment);

export default router;
