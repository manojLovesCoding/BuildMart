
import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

const categories = [
  {
    name: "Plywood",
    slug: "plywood",
    description: "Commercial, marine and waterproof plywood sheets.",
    image:
      "https://images.unsplash.com/photo-1513467655676-561b7d489a88",
  },
  {
    name: "Glass",
    slug: "glass",
    description: "Clear, toughened and decorative glass products.",
    image:
      "https://images.unsplash.com/photo-1497366754035-f200968a6e72",
  },
  {
    name: "Laminates",
    slug: "laminates",
    description: "Decorative and premium surface laminates.",
    image:
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c",
  },
  {
    name: "Hardware",
    slug: "hardware",
    description: "Door fittings, cabinet accessories and fasteners.",
    image:
      "https://images.unsplash.com/photo-1530124566582-a618bc2615dc",
  },
  {
    name: "Tools",
    slug: "tools",
    description: "Professional tools for construction and DIY projects.",
    image:
      "https://images.unsplash.com/photo-1504148455328-c376907d081c",
  },
];

const products = [
  // PLYWOOD
  {
    name: "Commercial Plywood 18mm",
    slug: "commercial-plywood-18mm",
    sku: "PLY-COM-018",
    brand: "Greenply",
    categorySlug: "plywood",
    pricingType: "FIXED" as const,
    unit: "SHEET" as const,
    price: "1850.00",
    costPrice: "1450.00",
    thickness: "18.00",
    quantity: "100",
    minStock: "10",
    description:
      "High-quality 18mm commercial plywood suitable for furniture, cabinets and interior applications.",
    image:
      "https://images.unsplash.com/photo-1513467655676-561b7d489a88",
  },
  {
    name: "Marine Plywood 18mm",
    slug: "marine-plywood-18mm",
    sku: "PLY-MAR-018",
    brand: "CenturyPly",
    categorySlug: "plywood",
    pricingType: "FIXED" as const,
    unit: "SHEET" as const,
    price: "2650.00",
    costPrice: "2150.00",
    thickness: "18.00",
    quantity: "65",
    minStock: "10",
    description:
      "Moisture-resistant marine plywood designed for kitchens and humid environments.",
    image:
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c",
  },
  {
    name: "BWR Plywood 12mm",
    slug: "bwr-plywood-12mm",
    sku: "PLY-BWR-012",
    brand: "Greenply",
    categorySlug: "plywood",
    pricingType: "FIXED" as const,
    unit: "SHEET" as const,
    price: "1450.00",
    costPrice: "1100.00",
    thickness: "12.00",
    quantity: "80",
    minStock: "10",
    description:
      "Boiling water resistant plywood for durable interior furniture applications.",
    image:
      "https://images.unsplash.com/photo-1513467655676-561b7d489a88",
  },

  // GLASS
  {
    name: "Clear Float Glass 5mm",
    slug: "clear-float-glass-5mm",
    sku: "GLS-CLR-005",
    brand: "Saint-Gobain",
    categorySlug: "glass",
    pricingType: "AREA" as const,
    unit: "SQ_FT" as const,
    price: "85.00",
    costPrice: "60.00",
    thickness: "5.00",
    quantity: "500",
    minStock: "50",
    description:
      "Clear float glass suitable for windows, partitions and general glazing.",
    image:
      "https://images.unsplash.com/photo-1497366754035-f200968a6e72",
  },
  {
    name: "Toughened Glass 8mm",
    slug: "toughened-glass-8mm",
    sku: "GLS-TOU-008",
    brand: "Saint-Gobain",
    categorySlug: "glass",
    pricingType: "AREA" as const,
    unit: "SQ_FT" as const,
    price: "180.00",
    costPrice: "135.00",
    thickness: "8.00",
    quantity: "300",
    minStock: "30",
    description:
      "Heat-treated safety glass for doors, partitions and modern interiors.",
    image:
      "https://images.unsplash.com/photo-1497366754035-f200968a6e72",
  },
  {
    name: "Frosted Glass 5mm",
    slug: "frosted-glass-5mm",
    sku: "GLS-FRO-005",
    brand: "Modiguard",
    categorySlug: "glass",
    pricingType: "AREA" as const,
    unit: "SQ_FT" as const,
    price: "125.00",
    costPrice: "90.00",
    thickness: "5.00",
    quantity: "200",
    minStock: "25",
    description:
      "Decorative frosted glass for privacy partitions and interior applications.",
    image:
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c",
  },

  // LAMINATES
  {
    name: "Decorative Laminate 1mm",
    slug: "decorative-laminate-1mm",
    sku: "LAM-DEC-001",
    brand: "Merino",
    categorySlug: "laminates",
    pricingType: "FIXED" as const,
    unit: "SHEET" as const,
    price: "950.00",
    costPrice: "700.00",
    thickness: "1.00",
    quantity: "120",
    minStock: "15",
    description:
      "Decorative laminate sheet for furniture, wardrobes and interior surfaces.",
    image:
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c",
  },
  {
    name: "Matte Finish Laminate",
    slug: "matte-finish-laminate",
    sku: "LAM-MAT-001",
    brand: "Greenlam",
    categorySlug: "laminates",
    pricingType: "FIXED" as const,
    unit: "SHEET" as const,
    price: "1250.00",
    costPrice: "920.00",
    thickness: "1.00",
    quantity: "90",
    minStock: "12",
    description:
      "Premium matte finish laminate for elegant and durable interior surfaces.",
    image:
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c",
  },
  {
    name: "High Gloss Laminate",
    slug: "high-gloss-laminate",
    sku: "LAM-GLO-001",
    brand: "CenturyLaminates",
    categorySlug: "laminates",
    pricingType: "FIXED" as const,
    unit: "SHEET" as const,
    price: "1450.00",
    costPrice: "1080.00",
    thickness: "1.00",
    quantity: "75",
    minStock: "10",
    description:
      "High-gloss decorative laminate for premium furniture and cabinetry.",
    image:
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c",
  },

  // HARDWARE
  {
    name: "Stainless Steel Door Hinges",
    slug: "stainless-steel-door-hinges",
    sku: "HDW-HNG-001",
    brand: "Hettich",
    categorySlug: "hardware",
    pricingType: "FIXED" as const,
    unit: "PIECE" as const,
    price: "120.00",
    costPrice: "75.00",
    thickness: null,
    quantity: "250",
    minStock: "30",
    description:
      "Durable stainless steel hinges for doors, cabinets and furniture.",
    image:
      "https://images.unsplash.com/photo-1530124566582-a618bc2615dc",
  },
  {
    name: "Cabinet Handle",
    slug: "cabinet-handle",
    sku: "HDW-HDL-001",
    brand: "Ebco",
    categorySlug: "hardware",
    pricingType: "FIXED" as const,
    unit: "PIECE" as const,
    price: "85.00",
    costPrice: "48.00",
    thickness: null,
    quantity: "180",
    minStock: "25",
    description:
      "Modern cabinet handle suitable for kitchen cabinets and wardrobes.",
    image:
      "https://images.unsplash.com/photo-1530124566582-a618bc2615dc",
  },
  {
    name: "Wood Screws Pack",
    slug: "wood-screws-pack",
    sku: "HDW-SCR-001",
    brand: "Fischer",
    categorySlug: "hardware",
    pricingType: "FIXED" as const,
    unit: "PACKET" as const,
    price: "150.00",
    costPrice: "95.00",
    thickness: null,
    quantity: "100",
    minStock: "15",
    description:
      "Multi-purpose wood screws for furniture assembly and woodworking.",
    image:
      "https://images.unsplash.com/photo-1530124566582-a618bc2615dc",
  },

  // TOOLS
  {
    name: "Measuring Tape 5 Meter",
    slug: "measuring-tape-5-meter",
    sku: "TLS-MET-005",
    brand: "Stanley",
    categorySlug: "tools",
    pricingType: "FIXED" as const,
    unit: "PIECE" as const,
    price: "250.00",
    costPrice: "160.00",
    thickness: null,
    quantity: "60",
    minStock: "10",
    description:
      "Durable 5-meter measuring tape for construction and measurement work.",
    image:
      "https://images.unsplash.com/photo-1504148455328-c376907d081c",
  },
  {
    name: "Electric Drill Machine",
    slug: "electric-drill-machine",
    sku: "TLS-DRL-001",
    brand: "Bosch",
    categorySlug: "tools",
    pricingType: "FIXED" as const,
    unit: "PIECE" as const,
    price: "2850.00",
    costPrice: "2250.00",
    thickness: null,
    quantity: "20",
    minStock: "5",
    description:
      "Powerful electric drill machine for drilling and installation tasks.",
    image:
      "https://images.unsplash.com/photo-1504148455328-c376907d081c",
  },
  {
    name: "Professional Screwdriver Set",
    slug: "professional-screwdriver-set",
    sku: "TLS-SDR-001",
    brand: "Taparia",
    categorySlug: "tools",
    pricingType: "FIXED" as const,
    unit: "BOX" as const,
    price: "650.00",
    costPrice: "420.00",
    thickness: null,
    quantity: "35",
    minStock: "8",
    description:
      "Multi-piece screwdriver set for repair, assembly and installation work.",
    image:
      "https://images.unsplash.com/photo-1504148455328-c376907d081c",
  },
];

async function main() {
  console.log("Starting BuildMart database seeding...");

  // Create or update categories
  for (const category of categories) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        description: category.description,
        image: category.image,
        isActive: true,
      },
      create: category,
    });
  }

  console.log(`Created/updated ${categories.length} categories.`);

  // Create or update products, images and inventory
  for (const item of products) {
    const category = await prisma.category.findUnique({
      where: { slug: item.categorySlug },
    });

    if (!category) {
      throw new Error(`Category not found: ${item.categorySlug}`);
    }

    const product = await prisma.product.upsert({
      where: { slug: item.slug },
      update: {
        name: item.name,
        sku: item.sku,
        description: item.description,
        brand: item.brand,
        pricingType: item.pricingType,
        unit: item.unit,
        price: item.price,
        costPrice: item.costPrice,
        thickness: item.thickness,
        isActive: true,
        categoryId: category.id,
      },
      create: {
        name: item.name,
        slug: item.slug,
        sku: item.sku,
        description: item.description,
        brand: item.brand,
        pricingType: item.pricingType,
        unit: item.unit,
        price: item.price,
        costPrice: item.costPrice,
        thickness: item.thickness,
        isActive: true,
        categoryId: category.id,
      },
    });

    // Add product image only if this product has no images
    const existingImage = await prisma.productImage.findFirst({
      where: { productId: product.id },
    });

    if (!existingImage) {
      await prisma.productImage.create({
        data: {
          productId: product.id,
          imageUrl: item.image,
          altText: item.name,
          isPrimary: true,
        },
      });
    }

    // Create or update inventory
    await prisma.inventory.upsert({
      where: { productId: product.id },
      update: {
        minStock: item.minStock,
      },
      create: {
        productId: product.id,
        quantity: item.quantity,
        minStock: item.minStock,
      },
    });
  }

  console.log(`Created/updated ${products.length} products.`);
  console.log("BuildMart database seeding completed successfully.");
}

main()
  .catch((error) => {
    console.error("Database seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
