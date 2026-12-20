
import { Router } from "express";
import {
  getProducts,
  getProductBySlug,
} from "../controllers/product.controller.js";

const router = Router();

// Get products with search, filters, sorting and pagination
router.get("/", getProducts);

// Get single product details
router.get("/:slug", getProductBySlug);

export default router;
