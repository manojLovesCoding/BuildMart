import { Router } from "express";

import {
  getMyCart,
  addToCart,
  updateCartItem,
  removeCartItem,
  clearCart,
} from "../controllers/cart.controller.js";

import { protect, authorizeRoles } from "../middleware/auth.middleware.js";

const router = Router();

// All cart routes require an authenticated customer.
router.use(protect, authorizeRoles("CUSTOMER"));

router.get("/", getMyCart);
router.post("/items", addToCart);
router.patch("/items/:itemId", updateCartItem);
router.delete("/items/:itemId", removeCartItem);
router.delete("/", clearCart);

export default router;
