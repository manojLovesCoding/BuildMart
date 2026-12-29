import { Router } from "express";

import {
  register,
  login,
  logout,
  getMe,
} from "../controllers/auth.controller.js";

import { protect } from "../middleware/auth.middleware.js";

import {
  loginRateLimiter,
  registrationRateLimiter,
} from "../middleware/rateLimit.middleware.js";

const router = Router();

// Public authentication endpoints.
router.post("/register", registrationRateLimiter, register);
router.post("/login", loginRateLimiter, login);

// Authenticated session endpoints.
router.post("/logout", logout);
router.get("/me", protect, getMe);

export default router;
