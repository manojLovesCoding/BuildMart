import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";

import { env } from "./config/env.js";

import authRoutes from "./routes/auth.routes.js";
import addressRoutes from "./routes/address.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import orderRoutes from "./routes/order.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import productRoutes from "./routes/product.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import checkoutRoutes from "./routes/checkout.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import adminOrderRoutes from "./routes/adminOrder.routes.js";
import adminProductRoutes from "./routes/adminProduct.routes.js";
import adminCategoryRoutes from "./routes/adminCategory.routes.js";
import adminInventoryRoutes from "./routes/adminInventory.routes.js";
import adminCustomerRoutes from "./routes/adminCustomer.routes.js";
import adminSupplierRoutes from "./routes/adminSupplier.routes.js";
import adminPurchaseRoutes from "./routes/adminPurchase.routes.js";

import managerRoutes from "./routes/manager/manager.routes.js";
import managerOrderRoutes from "./routes/manager/managerOrder.routes.js";
import managerProductRoutes from "./routes/manager/managerProduct.routes.js";
import managerCategoryRoutes from "./routes/manager/managerCategory.routes.js";
import managerInventoryRoutes from "./routes/manager/managerInventory.routes.js";
import managerCustomerRoutes from "./routes/manager/managerCustomer.routes.js";
import managerSupplierRoutes from "./routes/manager/managerSupplier.routes.js";
import managerPurchaseRoutes from "./routes/manager/managerPurchase.routes.js";

import employeeRoutes from "./routes/employee/employee.routes.js";
import employeeOrderRoutes from "./routes/employee/employeeOrder.routes.js";
import employeeProductRoutes from "./routes/employee/employeeProduct.routes.js";
import employeeInventoryRoutes from "./routes/employee/employeeInventory.routes.js";

import { handleRazorpayWebhook } from "./controllers/webhook.controller.js";
import { apiRateLimiter } from "./middleware/rateLimit.middleware.js";
import cloudinaryRoutes from "./routes/cloudinary.routes.js";

const app = express();

// Security headers.
app.use(helmet());

// Disable Express technology disclosure.
app.disable("x-powered-by");

// Configure allowed frontend origins using validated environment settings.
app.use(
  cors({
    origin: (origin, callback) => {
      // Requests without an Origin header include server-to-server clients.
      if (!origin || env.CLIENT_URL.includes(origin)) {
        callback(null, true);
        return;
      }

      // Browsers will not receive CORS permission for unapproved origins.
      callback(null, false);
    },
    credentials: true,
    optionsSuccessStatus: 204,
  }),
);

// Razorpay webhook must receive the original raw request body.
// Register this BEFORE express.json().
app.post(
  "/api/webhooks/razorpay",
  express.raw({
    type: "application/json",
    limit: "1mb",
  }),
  handleRazorpayWebhook,
);

app.use("/api", apiRateLimiter);

// General request body middleware with size limits.
app.use(
  express.json({
    limit: "1mb",
  }),
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "10kb",
    parameterLimit: 100,
  }),
);

app.use(cookieParser());

// Health check.
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "BuildMart API is running",
  });
});

// Authentication routes.
app.use("/api/auth", authRoutes);

// Customer routes.
app.use("/api/profile", profileRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/checkout", checkoutRoutes);

// Public catalogue routes.
app.use("/api/categories", categoryRoutes);
app.use("/api/products", productRoutes);

// Admin routes.
app.use("/api/admin", adminRoutes);
app.use("/api/admin/orders", adminOrderRoutes);
app.use("/api/admin/products", adminProductRoutes);
app.use("/api/admin/categories", adminCategoryRoutes);
app.use("/api/admin/inventory", adminInventoryRoutes);
app.use("/api/admin/customers", adminCustomerRoutes);
app.use("/api/admin/suppliers", adminSupplierRoutes);
app.use("/api/admin/purchases", adminPurchaseRoutes);

// Manager routes.
app.use("/api/manager", managerRoutes);
app.use("/api/manager/orders", managerOrderRoutes);
app.use("/api/manager/products", managerProductRoutes);
app.use("/api/manager/categories", managerCategoryRoutes);
app.use("/api/manager/inventory", managerInventoryRoutes);
app.use("/api/manager/customers", managerCustomerRoutes);
app.use("/api/manager/suppliers", managerSupplierRoutes);
app.use("/api/manager/purchases", managerPurchaseRoutes);

// Employee routes.
app.use("/api/employee", employeeRoutes);
app.use("/api/employee/orders", employeeOrderRoutes);
app.use("/api/employee/products", employeeProductRoutes);
app.use("/api/employee/inventory", employeeInventoryRoutes);

// Cloudinary routes.
app.use("/api/cloudinary", cloudinaryRoutes);

// Handle unknown API endpoints.
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found.",
  });
});

// Centralized error handler.
const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const errorStatus =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
      ? error.status
      : 500;

  const statusCode =
    errorStatus >= 400 && errorStatus <= 599 ? errorStatus : 500;

  // Keep internal error details out of API responses.
  const message =
    statusCode === 413
      ? "Request body is too large."
      : statusCode === 400
        ? "Invalid request."
        : "Internal server error.";

  res.status(statusCode).json({
    success: false,
    message,
  });
};

app.use(errorHandler);

export default app;
