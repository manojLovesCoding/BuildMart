import { Router } from "express";
import { getAdminDashboard } from "../controllers/admin.controller.js";
import {
  getAdminReportOverview,
  getAdminSalesReport,
  getAdminOrdersReport,
  getAdminInventoryReport,
  getAdminPurchasesReport,
  getAdminCustomersReport,
} from "../controllers/adminReport.controller.js";
import {
  getAdminSettings,
  updateAdminSettings,
} from "../controllers/adminSettings.controller.js";
import { authorizeRoles, protect } from "../middleware/auth.middleware.js";
import { UserRole } from "../../generated/prisma/client.js";

const router = Router();

router.use(protect);
router.use(authorizeRoles(UserRole.ADMIN));

router.get("/dashboard", getAdminDashboard);

// Reports
router.get("/reports/overview", getAdminReportOverview);
router.get("/reports/sales", getAdminSalesReport);
router.get("/reports/orders", getAdminOrdersReport);
router.get("/reports/inventory", getAdminInventoryReport);
router.get("/reports/purchases", getAdminPurchasesReport);
router.get("/reports/customers", getAdminCustomersReport);

// Store Settings
router.get("/settings", getAdminSettings);
router.patch("/settings", updateAdminSettings);

export default router;
