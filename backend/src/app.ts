import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";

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
import { handleRazorpayWebhook } from "./controllers/webhook.controller.js";
import cloudinaryRoutes from "./routes/cloudinary.routes.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

// Razorpay webhook must receive the original raw request body.
// IMPORTANT: Register this BEFORE express.json().
app.post(
  "/api/webhooks/razorpay",
  express.raw({ type: "application/json" }),
  handleRazorpayWebhook,
);

// General request body middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "BuildMart API is running",
  });
});

// Authentication routes
app.use("/api/auth", authRoutes);

// Customer profile routes
app.use("/api/profile", profileRoutes);

// Customer address routes
app.use("/api/addresses", addressRoutes);

// Customer order routes
app.use("/api/orders", orderRoutes);

// Public category routes
app.use("/api/categories", categoryRoutes);

// Public product routes
app.use("/api/products", productRoutes);

// Customer shopping cart routes
app.use("/api/cart", cartRoutes);

// Customer checkout routes
app.use("/api/checkout", checkoutRoutes);

// Admin routes
app.use("/api/admin", adminRoutes);

app.use("/api/admin/orders", adminOrderRoutes);

app.use("/api/admin/products", adminProductRoutes);

app.use("/api/admin/categories", adminCategoryRoutes);

app.use("/api/admin/inventory", adminInventoryRoutes);

app.use("/api/admin/customers", adminCustomerRoutes);

app.use("/api/admin/suppliers", adminSupplierRoutes);

app.use("/api/admin/purchases", adminPurchaseRoutes);

app.use("/api/cloudinary", cloudinaryRoutes);

export default app;
