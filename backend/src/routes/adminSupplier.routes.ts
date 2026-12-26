
import { Router } from "express";
import {
  createAdminSupplier,
  getAdminSupplierById,
  getAdminSuppliers,
  updateAdminSupplier,
  updateAdminSupplierStatus,
} from "../controllers/adminSupplier.controller.js";
import { protect, authorizeRoles } from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

router.get("/", getAdminSuppliers);
router.get("/:id", getAdminSupplierById);
router.post("/", createAdminSupplier);
router.patch("/:id/status", updateAdminSupplierStatus);
router.patch("/:id", updateAdminSupplier);

export default router;
