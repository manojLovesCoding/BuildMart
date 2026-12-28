
import { Router } from "express";
import {
  createManagerProduct,
  getManagerProductById,
  getManagerProductCategories,
  getManagerProducts,
  updateManagerProduct,
  updateManagerProductStatus,
} from "../../controllers/manager/managerProduct.controller.js";
import {
  authorizeRoles,
  protect,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.MANAGER));

// Keep this static route above /:id.
router.get("/categories", getManagerProductCategories);

router.get("/", getManagerProducts);
router.get("/:id", getManagerProductById);

router.post("/", createManagerProduct);
router.patch("/:id", updateManagerProduct);
router.patch("/:id/status", updateManagerProductStatus);

export default router;