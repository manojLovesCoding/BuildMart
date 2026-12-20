
import { Router } from "express";
import {
  getProfile,
  updateProfile,
} from "../controllers/profile.controller.js";
import { protect } from "../middleware/auth.middleware.js";

const router = Router();

// All profile routes require authentication.
router.use(protect);

router.get("/", getProfile);
router.put("/", updateProfile);

export default router;
