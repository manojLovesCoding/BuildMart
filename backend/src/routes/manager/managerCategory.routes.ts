import { Router } from "express";
import {
  createManagerCategory,
  getManagerCategories,
  getManagerCategoryById,
  updateManagerCategory,
  updateManagerCategoryStatus,
} from "../../controllers/manager/managerCategory.controller.js";
import {
  authorizeRoles,
  protect,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.MANAGER));

router.get("/", getManagerCategories);
router.get("/:id", getManagerCategoryById);

router.post("/", createManagerCategory);
router.patch("/:id", updateManagerCategory);
router.patch("/:id/status", updateManagerCategoryStatus);

export default router;