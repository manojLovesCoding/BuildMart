
import { Router } from "express";
import {
  createManagerSupplier,
  getManagerSupplierById,
  getManagerSuppliers,
  updateManagerSupplier,
  updateManagerSupplierStatus,
} from "../../controllers/manager/managerSupplier.controller.js";
import {
  protect,
  authorizeRoles,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.MANAGER));

router.get("/", getManagerSuppliers);
router.get("/:id", getManagerSupplierById);
router.post("/", createManagerSupplier);
router.patch("/:id/status", updateManagerSupplierStatus);
router.patch("/:id", updateManagerSupplier);

export default router;
