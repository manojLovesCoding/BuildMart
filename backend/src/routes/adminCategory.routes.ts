
import { Router } from "express";
import {
  createAdminCategory,
  getAdminCategories,
  getAdminCategoryById,
  updateAdminCategory,
  updateAdminCategoryStatus,
} from "../controllers/adminCategory.controller.js";
import {
  authorizeRoles,
  protect,
} from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

router.get("/", getAdminCategories);
router.get("/:id", getAdminCategoryById);

router.post("/", createAdminCategory);
router.patch("/:id", updateAdminCategory);
router.patch("/:id/status", updateAdminCategoryStatus);

export default router;
