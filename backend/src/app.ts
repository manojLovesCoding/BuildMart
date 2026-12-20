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

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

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

app.use("/api/checkout", checkoutRoutes);

export default app;
