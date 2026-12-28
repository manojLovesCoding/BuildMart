
import { Router } from "express";
import {
  getEmployeeProductById,
  getEmployeeProductCategories,
  getEmployeeProducts,
} from "../../controllers/employee/employeeProduct.controller.js";
import {
  authorizeRoles,
  protect,
} from "../../middleware/auth.middleware.js";
import { UserRole } from "../../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.EMPLOYEE));

// Keep this static route above /:id.
router.get("/categories", getEmployeeProductCategories);

router.get("/", getEmployeeProducts);
router.get("/:id", getEmployeeProductById);

export default router;
