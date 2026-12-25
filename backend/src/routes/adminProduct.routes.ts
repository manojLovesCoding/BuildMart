
import { Router } from "express";
import {
  createAdminProduct,
  getAdminProductById,
  getAdminProductCategories,
  getAdminProducts,
  updateAdminProduct,
  updateAdminProductStatus,
} from "../controllers/adminProduct.controller.js";
import { authorizeRoles, protect } from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

// Keep this static route above /:id.
router.get("/categories", getAdminProductCategories);

router.get("/", getAdminProducts);
router.get("/:id", getAdminProductById);

router.post("/", createAdminProduct);
router.patch("/:id", updateAdminProduct);
router.patch("/:id/status", updateAdminProductStatus);

export default router;
