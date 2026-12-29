import { MeasurementUnit, ProductPricingType, Prisma, StockMovementType, } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
import cloudinary from "../config/cloudinary.js";
class AdminProductError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "AdminProductError";
        this.statusCode = statusCode;
    }
}
const pricingTypes = Object.values(ProductPricingType);
const measurementUnits = Object.values(MeasurementUnit);
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_PAGE = 100000;
const MAX_LIMIT = 50;
const MAX_SEARCH_LENGTH = 100;
const MAX_CATEGORY_ID_LENGTH = 100;
const parsePositiveInteger = (value, fallback, maximum) => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value !== "string" || !/^\d+$/.test(value)) {
        return null;
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
        return null;
    }
    return parsed;
};
function getString(value) {
    return typeof value === "string" ? value.trim() : undefined;
}
function parseNonNegativeNumber(value, fieldName, options = {}) {
    if (value === undefined || value === null || value === "") {
        if (options.required) {
            throw new AdminProductError(`${fieldName} is required.`);
        }
        return undefined;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) ||
        parsed < 0 ||
        (!options.allowZero && parsed === 0)) {
        throw new AdminProductError(`${fieldName} must be a valid ${options.allowZero ? "non-negative" : "positive"} number.`);
    }
    return parsed;
}
function parseBoolean(value, fieldName) {
    if (typeof value !== "boolean") {
        throw new AdminProductError(`${fieldName} must be true or false.`);
    }
    return value;
}
function slugify(value) {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}
function validateSlug(value) {
    const slug = slugify(value);
    if (!slug) {
        throw new AdminProductError("A valid product slug is required.");
    }
    return slug;
}
async function getUniqueSlug(name, requestedSlug, excludeProductId) {
    const baseSlug = validateSlug(requestedSlug || name);
    let candidate = baseSlug;
    let suffix = 1;
    while (true) {
        const existing = await prisma.product.findUnique({
            where: { slug: candidate },
            select: { id: true },
        });
        if (!existing || existing.id === excludeProductId) {
            return candidate;
        }
        if (requestedSlug) {
            throw new AdminProductError("This product slug is already in use.", 409);
        }
        suffix += 1;
        candidate = `${baseSlug}-${suffix}`;
    }
}
function parseImages(value) {
    if (!Array.isArray(value)) {
        throw new AdminProductError("Images must be provided as an array.");
    }
    const images = value.map((item, index) => {
        if (!item || typeof item !== "object") {
            throw new AdminProductError(`Image ${index + 1} is invalid.`);
        }
        const image = item;
        const imageUrl = getString(image.imageUrl);
        const publicId = getString(image.publicId);
        if (!imageUrl) {
            throw new AdminProductError(`Image ${index + 1} must have an imageUrl.`);
        }
        if (!publicId) {
            throw new AdminProductError(`Image ${index + 1} must have a Cloudinary publicId.`);
        }
        try {
            const url = new URL(imageUrl);
            if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") {
                throw new Error("Invalid Cloudinary URL.");
            }
        }
        catch {
            throw new AdminProductError(`Image ${index + 1} must have a valid Cloudinary secure URL.`);
        }
        if (!publicId.startsWith("buildmart/products/")) {
            throw new AdminProductError(`Image ${index + 1} has an invalid Cloudinary public ID.`);
        }
        if (image.altText !== undefined &&
            image.altText !== null &&
            typeof image.altText !== "string") {
            throw new AdminProductError(`Image ${index + 1} altText must be a string.`);
        }
        if (image.isPrimary !== undefined && typeof image.isPrimary !== "boolean") {
            throw new AdminProductError(`Image ${index + 1} isPrimary must be true or false.`);
        }
        return {
            imageUrl,
            publicId,
            altText: typeof image.altText === "string" ? image.altText.trim() : null,
            isPrimary: image.isPrimary === true,
        };
    });
    const publicIds = images.map((image) => image.publicId);
    if (new Set(publicIds).size !== publicIds.length) {
        throw new AdminProductError("The same Cloudinary image cannot be added more than once.");
    }
    if (images.filter((image) => image.isPrimary).length > 1) {
        throw new AdminProductError("Only one product image can be marked as primary.");
    }
    if (images.length > 0 && !images.some((image) => image.isPrimary)) {
        images[0].isPrimary = true;
    }
    return images;
}
async function verifyCloudinaryImages(images) {
    await Promise.all(images.map(async (image, index) => {
        let resource;
        try {
            resource = await cloudinary.api.resource(image.publicId, {
                resource_type: "image",
            });
        }
        catch (error) {
            console.error(`Cloudinary verification failed for image ${index + 1}:`, error);
            throw new AdminProductError(`Image ${index + 1} could not be verified in Cloudinary.`, 422);
        }
        if (resource.public_id !== image.publicId ||
            resource.resource_type !== "image" ||
            resource.secure_url !== image.imageUrl ||
            !resource.public_id.startsWith("buildmart/products/")) {
            throw new AdminProductError(`Image ${index + 1} does not match its verified Cloudinary asset.`, 422);
        }
    }));
}
async function deleteCloudinaryImages(publicIds) {
    const uniquePublicIds = [...new Set(publicIds)];
    const results = await Promise.allSettled(uniquePublicIds.map((publicId) => cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
        invalidate: true,
    })));
    results.forEach((result, index) => {
        if (result.status === "rejected") {
            console.error(`Failed to delete Cloudinary image ${uniquePublicIds[index]}:`, result.reason);
        }
        else if (result.value.result !== "ok" &&
            result.value.result !== "not found") {
            console.error(`Cloudinary image cleanup was not confirmed for ${uniquePublicIds[index]}:`, result.value);
        }
    });
}
function handleAdminProductError(res, error, next) {
    if (error instanceof AdminProductError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002") {
        return res.status(409).json({
            success: false,
            message: "A product with this SKU or slug already exists.",
        });
    }
    return next(error);
}
const productListInclude = {
    category: {
        select: {
            id: true,
            name: true,
            slug: true,
        },
    },
    inventory: {
        select: {
            quantity: true,
            minStock: true,
            updatedAt: true,
        },
    },
    images: {
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    },
};
export const getAdminProductCategories = async (_req, res, next) => {
    try {
        const categories = await prisma.category.findMany({
            where: { isActive: true },
            select: {
                id: true,
                name: true,
                slug: true,
                description: true,
            },
            orderBy: { name: "asc" },
        });
        return res.status(200).json({
            success: true,
            message: "Product categories retrieved successfully.",
            categories,
        });
    }
    catch (error) {
        return handleAdminProductError(res, error, next);
    }
};
export const getAdminProducts = async (req, res, next) => {
    try {
        const page = parsePositiveInteger(req.query.page, DEFAULT_PAGE, MAX_PAGE);
        const limit = parsePositiveInteger(req.query.limit, DEFAULT_LIMIT, MAX_LIMIT);
        if (page === null) {
            throw new AdminProductError("Invalid page number.");
        }
        if (limit === null) {
            throw new AdminProductError(`Limit must be between 1 and ${MAX_LIMIT}.`);
        }
        const searchValue = req.query.search;
        if (searchValue !== undefined && typeof searchValue !== "string") {
            throw new AdminProductError("Invalid search parameter.");
        }
        const search = typeof searchValue === "string" ? searchValue.trim() : "";
        if (search.length > MAX_SEARCH_LENGTH) {
            throw new AdminProductError(`Search cannot exceed ${MAX_SEARCH_LENGTH} characters.`);
        }
        const categoryValue = req.query.categoryId;
        if (categoryValue !== undefined && typeof categoryValue !== "string") {
            throw new AdminProductError("Invalid category ID.");
        }
        const categoryId = typeof categoryValue === "string" ? categoryValue.trim() : "";
        if (categoryId.length > MAX_CATEGORY_ID_LENGTH) {
            throw new AdminProductError("Invalid category ID.");
        }
        const pricingTypeValue = req.query.pricingType;
        if (pricingTypeValue !== undefined &&
            typeof pricingTypeValue !== "string") {
            throw new AdminProductError("Invalid product pricing type.");
        }
        const pricingType = typeof pricingTypeValue === "string" ? pricingTypeValue.trim() : "";
        if (pricingType &&
            !pricingTypes.includes(pricingType)) {
            throw new AdminProductError("Invalid product pricing type.");
        }
        const statusValue = req.query.status;
        if (statusValue !== undefined && typeof statusValue !== "string") {
            throw new AdminProductError("Invalid product status.");
        }
        const status = typeof statusValue === "string"
            ? statusValue.trim().toUpperCase()
            : "ALL";
        if (!["ALL", "ACTIVE", "INACTIVE"].includes(status)) {
            throw new AdminProductError("Status must be ALL, ACTIVE or INACTIVE.");
        }
        const sortValue = req.query.sort;
        if (sortValue !== undefined && typeof sortValue !== "string") {
            throw new AdminProductError("Invalid product sorting option.");
        }
        const sort = typeof sortValue === "string" ? sortValue.trim() : "newest";
        const allowedSortOptions = [
            "newest",
            "name_asc",
            "name_desc",
            "price_asc",
            "price_desc",
        ];
        if (!allowedSortOptions.includes(sort)) {
            throw new AdminProductError("Invalid product sorting option.");
        }
        const orderBy = [
            ...(sort === "name_asc"
                ? [{ name: "asc" }]
                : sort === "name_desc"
                    ? [{ name: "desc" }]
                    : sort === "price_asc"
                        ? [{ price: "asc" }]
                        : sort === "price_desc"
                            ? [{ price: "desc" }]
                            : [{ createdAt: "desc" }]),
            { id: "desc" },
        ];
        const where = {
            ...(search
                ? {
                    OR: [
                        {
                            name: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                        {
                            sku: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                        {
                            brand: {
                                contains: search,
                                mode: "insensitive",
                            },
                        },
                    ],
                }
                : {}),
            ...(categoryId ? { categoryId } : {}),
            ...(pricingType
                ? { pricingType: pricingType }
                : {}),
            ...(status === "ACTIVE"
                ? { isActive: true }
                : status === "INACTIVE"
                    ? { isActive: false }
                    : {}),
        };
        const totalProducts = await prisma.product.count({ where });
        const totalPages = Math.max(1, Math.ceil(totalProducts / limit));
        const currentPage = Math.min(page, totalPages);
        const skip = (currentPage - 1) * limit;
        const products = await prisma.product.findMany({
            where,
            include: productListInclude,
            orderBy,
            skip,
            take: limit,
        });
        res.status(200).json({
            success: true,
            message: "Products retrieved successfully.",
            products,
            pagination: {
                currentPage,
                limit,
                totalProducts,
                totalPages,
                hasNextPage: currentPage < totalPages,
                hasPreviousPage: currentPage > 1,
            },
        });
    }
    catch (error) {
        if (error instanceof AdminProductError) {
            res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
            return;
        }
        next(error);
    }
};
export const getAdminProductById = async (req, res, next) => {
    try {
        const id = getString(req.params.id);
        if (!id) {
            throw new AdminProductError("A valid product ID is required.");
        }
        const product = await prisma.product.findUnique({
            where: { id },
            include: {
                category: {
                    select: {
                        id: true,
                        name: true,
                        slug: true,
                        isActive: true,
                    },
                },
                images: {
                    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
                },
                inventory: true,
                stockMovements: {
                    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                    take: 10,
                },
            },
        });
        if (!product) {
            throw new AdminProductError("Product not found.", 404);
        }
        return res.status(200).json({
            success: true,
            message: "Product details retrieved successfully.",
            product,
        });
    }
    catch (error) {
        return handleAdminProductError(res, error, next);
    }
};
export const createAdminProduct = async (req, res, next) => {
    try {
        const body = req.body;
        const name = getString(body.name);
        const sku = getString(body.sku)?.toUpperCase();
        const categoryId = getString(body.categoryId);
        const pricingType = getString(body.pricingType);
        const unit = getString(body.unit);
        if (!name) {
            throw new AdminProductError("Product name is required.");
        }
        if (!sku) {
            throw new AdminProductError("Product SKU is required.");
        }
        if (!categoryId) {
            throw new AdminProductError("Product category is required.");
        }
        if (!pricingType || !pricingTypes.includes(pricingType)) {
            throw new AdminProductError("A valid pricing type is required.");
        }
        if (!unit || !measurementUnits.includes(unit)) {
            throw new AdminProductError("A valid measurement unit is required.");
        }
        const price = parseNonNegativeNumber(body.price, "Price", {
            required: true,
        });
        const costPrice = parseNonNegativeNumber(body.costPrice, "Cost price", {
            allowZero: true,
        });
        const thickness = parseNonNegativeNumber(body.thickness, "Thickness");
        const openingStock = parseNonNegativeNumber(body.openingStock ?? 0, "Opening stock", { allowZero: true });
        const minStock = parseNonNegativeNumber(body.minStock ?? 0, "Minimum stock", { allowZero: true });
        const description = getString(body.description);
        const brand = getString(body.brand);
        const requestedSlug = getString(body.slug);
        const images = body.images === undefined ? [] : parseImages(body.images);
        await verifyCloudinaryImages(images);
        const category = await prisma.category.findFirst({
            where: { id: categoryId, isActive: true },
            select: { id: true },
        });
        if (!category) {
            throw new AdminProductError("The selected category does not exist or is inactive.", 404);
        }
        const slug = await getUniqueSlug(name, requestedSlug);
        const product = await prisma.$transaction(async (tx) => {
            const createdProduct = await tx.product.create({
                data: {
                    name,
                    slug,
                    sku,
                    description: description || null,
                    brand: brand || null,
                    categoryId,
                    pricingType,
                    unit,
                    price: new Prisma.Decimal(price),
                    costPrice: costPrice === undefined ? null : new Prisma.Decimal(costPrice),
                    thickness: thickness === undefined ? null : new Prisma.Decimal(thickness),
                    images: {
                        create: images.map((image) => ({
                            imageUrl: image.imageUrl,
                            publicId: image.publicId,
                            altText: image.altText,
                            isPrimary: image.isPrimary === true,
                        })),
                    },
                    inventory: {
                        create: {
                            quantity: new Prisma.Decimal(openingStock),
                            minStock: new Prisma.Decimal(minStock),
                        },
                    },
                },
                include: productListInclude,
            });
            if (openingStock > 0) {
                await tx.stockMovement.create({
                    data: {
                        productId: createdProduct.id,
                        type: StockMovementType.ADJUSTMENT_IN,
                        quantity: new Prisma.Decimal(openingStock),
                        reference: `OPENING-STOCK-${createdProduct.sku}`,
                        notes: "Initial stock recorded during product creation.",
                    },
                });
            }
            return createdProduct;
        });
        return res.status(201).json({
            success: true,
            message: "Product created successfully.",
            product,
        });
    }
    catch (error) {
        return handleAdminProductError(res, error, next);
    }
};
export const updateAdminProduct = async (req, res, next) => {
    try {
        const id = getString(req.params.id);
        if (!id) {
            throw new AdminProductError("A valid product ID is required.");
        }
        const body = req.body;
        const existingProduct = await prisma.product.findUnique({
            where: { id },
            select: {
                id: true,
                name: true,
                slug: true,
                sku: true,
            },
        });
        if (!existingProduct) {
            throw new AdminProductError("Product not found.", 404);
        }
        const data = {};
        if (body.name !== undefined) {
            const name = getString(body.name);
            if (!name) {
                throw new AdminProductError("Product name cannot be empty.");
            }
            data.name = name;
        }
        if (body.slug !== undefined) {
            const requestedSlug = getString(body.slug);
            if (!requestedSlug) {
                throw new AdminProductError("Product slug cannot be empty.");
            }
            data.slug = await getUniqueSlug(requestedSlug, requestedSlug, id);
        }
        if (body.sku !== undefined) {
            const sku = getString(body.sku)?.toUpperCase();
            if (!sku) {
                throw new AdminProductError("Product SKU cannot be empty.");
            }
            data.sku = sku;
        }
        if (body.description !== undefined) {
            if (body.description !== null && typeof body.description !== "string") {
                throw new AdminProductError("Product description must be a string or null.");
            }
            data.description =
                typeof body.description === "string"
                    ? body.description.trim() || null
                    : null;
        }
        if (body.brand !== undefined) {
            if (body.brand !== null && typeof body.brand !== "string") {
                throw new AdminProductError("Product brand must be a string or null.");
            }
            data.brand =
                typeof body.brand === "string" ? body.brand.trim() || null : null;
        }
        if (body.categoryId !== undefined) {
            const categoryId = getString(body.categoryId);
            if (!categoryId) {
                throw new AdminProductError("A valid category is required.");
            }
            const category = await prisma.category.findFirst({
                where: { id: categoryId, isActive: true },
                select: { id: true },
            });
            if (!category) {
                throw new AdminProductError("The selected category does not exist or is inactive.", 404);
            }
            data.category = {
                connect: { id: categoryId },
            };
        }
        if (body.pricingType !== undefined) {
            const pricingType = getString(body.pricingType);
            if (!pricingType ||
                !pricingTypes.includes(pricingType)) {
                throw new AdminProductError("Invalid product pricing type.");
            }
            data.pricingType = pricingType;
        }
        if (body.unit !== undefined) {
            const unit = getString(body.unit);
            if (!unit || !measurementUnits.includes(unit)) {
                throw new AdminProductError("Invalid measurement unit.");
            }
            data.unit = unit;
        }
        if (body.price !== undefined) {
            const price = parseNonNegativeNumber(body.price, "Price", {
                required: true,
            });
            data.price = new Prisma.Decimal(price);
        }
        if (body.costPrice !== undefined) {
            const costPrice = body.costPrice === null
                ? undefined
                : parseNonNegativeNumber(body.costPrice, "Cost price", {
                    allowZero: true,
                });
            data.costPrice =
                body.costPrice === null || costPrice === undefined
                    ? null
                    : new Prisma.Decimal(costPrice);
        }
        if (body.thickness !== undefined) {
            const thickness = body.thickness === null
                ? undefined
                : parseNonNegativeNumber(body.thickness, "Thickness");
            data.thickness =
                body.thickness === null || thickness === undefined
                    ? null
                    : new Prisma.Decimal(thickness);
        }
        if (body.minStock !== undefined) {
            const minStock = parseNonNegativeNumber(body.minStock, "Minimum stock", {
                allowZero: true,
            });
            data.inventory = {
                upsert: {
                    create: {
                        quantity: new Prisma.Decimal(0),
                        minStock: new Prisma.Decimal(minStock),
                    },
                    update: {
                        minStock: new Prisma.Decimal(minStock),
                    },
                },
            };
        }
        const images = body.images === undefined ? undefined : parseImages(body.images);
        if (images !== undefined) {
            await verifyCloudinaryImages(images);
        }
        const result = await prisma.$transaction(async (tx) => {
            // Serialize updates to this product.
            const lockedProducts = await tx.$queryRaw `
          SELECT "id"
          FROM "Product"
          WHERE "id" = ${id}
          FOR UPDATE
        `;
            if (lockedProducts.length === 0) {
                throw new AdminProductError("Product not found.", 404);
            }
            // Read the current image records after acquiring the lock.
            const oldImages = images !== undefined
                ? await tx.productImage.findMany({
                    where: { productId: id },
                    select: { publicId: true },
                })
                : [];
            if (images !== undefined) {
                await tx.productImage.deleteMany({
                    where: { productId: id },
                });
                data.images = {
                    create: images.map((image) => ({
                        imageUrl: image.imageUrl,
                        publicId: image.publicId,
                        altText: image.altText,
                        isPrimary: image.isPrimary === true,
                    })),
                };
            }
            const product = await tx.product.update({
                where: { id },
                data,
                include: productListInclude,
            });
            return {
                product,
                oldImages,
            };
        }, {
            maxWait: 5000,
            timeout: 10000,
        });
        const product = result.product;
        if (images !== undefined) {
            const retainedPublicIds = new Set(images.map((image) => image.publicId));
            const removedPublicIds = result.oldImages
                .map((image) => image.publicId)
                .filter((publicId) => publicId !== null && !retainedPublicIds.has(publicId));
            await deleteCloudinaryImages(removedPublicIds);
        }
        return res.status(200).json({
            success: true,
            message: "Product updated successfully.",
            product,
        });
    }
    catch (error) {
        return handleAdminProductError(res, error, next);
    }
};
export const updateAdminProductStatus = async (req, res, next) => {
    try {
        const id = getString(req.params.id);
        if (!id) {
            throw new AdminProductError("A valid product ID is required.");
        }
        const isActive = parseBoolean(req.body.isActive, "isActive");
        const existingProduct = await prisma.product.findUnique({
            where: { id },
            select: { id: true },
        });
        if (!existingProduct) {
            throw new AdminProductError("Product not found.", 404);
        }
        const product = await prisma.product.update({
            where: { id },
            data: { isActive },
            select: {
                id: true,
                name: true,
                sku: true,
                isActive: true,
                updatedAt: true,
            },
        });
        return res.status(200).json({
            success: true,
            message: isActive
                ? "Product activated successfully."
                : "Product deactivated successfully.",
            product,
        });
    }
    catch (error) {
        return handleAdminProductError(res, error, next);
    }
};
