import { FulfillmentType, OrderStatus, PaymentStatus, PurchaseStatus, UserRole, } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
const SUCCESSFUL_PAYMENT_STATUSES = [
    PaymentStatus.PAID,
    PaymentStatus.COD_COLLECTED,
];
const VALID_ORDER_STATUSES = Object.values(OrderStatus);
const VALID_FULFILLMENT_TYPES = Object.values(FulfillmentType);
const MAX_DATE_RANGE_DAYS = 366;
const REPORT_RECORD_LIMIT = 500;
class ReportError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.name = "ReportError";
        this.statusCode = statusCode;
    }
}
const parseDate = (value, field) => {
    if (typeof value !== "string" || !value.trim()) {
        throw new ReportError(`${field} must use YYYY-MM-DD format.`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new ReportError(`${field} must use YYYY-MM-DD format.`);
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value) {
        throw new ReportError(`${field} is not a valid date.`);
    }
    return date;
};
const getDateRange = (req) => {
    const { startDate, endDate } = req.query;
    if ((startDate !== undefined && typeof startDate !== "string") ||
        (endDate !== undefined && typeof endDate !== "string")) {
        throw new ReportError("Invalid date parameters.");
    }
    const start = startDate !== undefined ? parseDate(startDate, "startDate") : undefined;
    let end = endDate !== undefined ? parseDate(endDate, "endDate") : undefined;
    if (start && end && start > end) {
        throw new ReportError("startDate cannot be after endDate.");
    }
    if (end) {
        end = new Date(end);
        end.setUTCDate(end.getUTCDate() + 1);
    }
    if (start && end) {
        const days = (end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000);
        if (days > MAX_DATE_RANGE_DAYS) {
            throw new ReportError(`Date range cannot exceed ${MAX_DATE_RANGE_DAYS} days.`);
        }
    }
    return {
        ...(start && { startDate: start }),
        ...(end && { endDate: end }),
    };
};
const getDateWhere = (range) => ({
    ...(range.startDate || range.endDate
        ? {
            gte: range.startDate,
            lt: range.endDate,
        }
        : {}),
});
const getDateRangeResponse = (range) => ({
    startDate: range.startDate ?? null,
    endDate: range.endDate ? new Date(range.endDate.getTime() - 1) : null,
});
const handleReportError = (res, error, next, label) => {
    if (error instanceof ReportError) {
        res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
        return;
    }
    console.error(`${label}:`, error);
    next(error);
};
const toNumber = (value) => Number(value ?? 0);
const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
// -----------------------------------------------------------------------------
// 1. REPORT OVERVIEW
// GET /api/admin/reports/overview
// -----------------------------------------------------------------------------
export const getAdminReportOverview = async (req, res, next) => {
    try {
        const range = getDateRange(req);
        const createdAt = getDateWhere(range);
        const [totalOrders, cancelledOrders, totalCustomers, newCustomers, totalPurchases, receivedPurchases, revenueResult, purchaseResult,] = await Promise.all([
            prisma.order.count({
                where: { createdAt },
            }),
            prisma.order.count({
                where: {
                    createdAt,
                    status: OrderStatus.CANCELLED,
                },
            }),
            prisma.user.count({
                where: {
                    role: UserRole.CUSTOMER,
                },
            }),
            prisma.user.count({
                where: {
                    role: UserRole.CUSTOMER,
                    createdAt,
                },
            }),
            prisma.purchase.count({
                where: { createdAt },
            }),
            prisma.purchase.count({
                where: {
                    createdAt,
                    status: PurchaseStatus.RECEIVED,
                },
            }),
            prisma.payment.aggregate({
                where: {
                    status: {
                        in: SUCCESSFUL_PAYMENT_STATUSES,
                    },
                    createdAt,
                },
                _sum: {
                    amount: true,
                },
            }),
            prisma.purchase.aggregate({
                where: {
                    status: PurchaseStatus.RECEIVED,
                    createdAt,
                },
                _sum: {
                    totalAmount: true,
                },
            }),
        ]);
        return res.status(200).json({
            success: true,
            overview: {
                totalOrders,
                cancelledOrders,
                totalCustomers,
                newCustomers,
                totalPurchases,
                receivedPurchases,
                revenue: roundMoney(toNumber(revenueResult._sum.amount)),
                receivedPurchaseAmount: roundMoney(toNumber(purchaseResult._sum.totalAmount)),
                dateRange: getDateRangeResponse(range),
            },
        });
    }
    catch (error) {
        handleReportError(res, error, next, "Report overview");
    }
};
// -----------------------------------------------------------------------------
// 2. SALES REPORT
// GET /api/admin/reports/sales
// -----------------------------------------------------------------------------
export const getAdminSalesReport = async (req, res, next) => {
    try {
        const range = getDateRange(req);
        const createdAt = getDateWhere(range);
        const [payments, paymentBreakdown, orderTotals, transactionCount, revenueResult,] = await Promise.all([
            prisma.payment.findMany({
                where: {
                    status: {
                        in: SUCCESSFUL_PAYMENT_STATUSES,
                    },
                    createdAt,
                },
                select: {
                    id: true,
                    amount: true,
                    createdAt: true,
                },
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            }),
            prisma.payment.groupBy({
                by: ["method"],
                where: {
                    status: {
                        in: SUCCESSFUL_PAYMENT_STATUSES,
                    },
                    createdAt,
                },
                _sum: {
                    amount: true,
                },
                _count: {
                    _all: true,
                },
            }),
            prisma.order.aggregate({
                where: {
                    createdAt,
                    status: {
                        not: OrderStatus.CANCELLED,
                    },
                },
                _sum: {
                    subtotal: true,
                    taxAmount: true,
                    deliveryCharge: true,
                },
            }),
            prisma.payment.count({
                where: {
                    status: {
                        in: SUCCESSFUL_PAYMENT_STATUSES,
                    },
                    createdAt,
                },
            }),
            prisma.payment.aggregate({
                where: {
                    status: {
                        in: SUCCESSFUL_PAYMENT_STATUSES,
                    },
                    createdAt,
                },
                _sum: {
                    amount: true,
                },
            }),
        ]);
        const dailySales = new Map();
        for (const payment of payments) {
            const date = payment.createdAt.toISOString().slice(0, 10);
            const amount = toNumber(payment.amount);
            const current = dailySales.get(date) ?? {
                revenue: 0,
                transactions: 0,
            };
            current.revenue = roundMoney(current.revenue + amount);
            current.transactions += 1;
            dailySales.set(date, current);
        }
        const totalRevenue = roundMoney(toNumber(revenueResult._sum.amount));
        const paymentMethods = paymentBreakdown.map((item) => ({
            method: item.method,
            transactionCount: item._count._all,
            revenue: roundMoney(toNumber(item._sum.amount)),
        }));
        return res.status(200).json({
            success: true,
            sales: {
                totalRevenue,
                totalTransactions: transactionCount,
                averageTransactionValue: transactionCount > 0
                    ? roundMoney(totalRevenue / transactionCount)
                    : 0,
                orderFinancials: {
                    subtotal: roundMoney(toNumber(orderTotals._sum.subtotal)),
                    taxAmount: roundMoney(toNumber(orderTotals._sum.taxAmount)),
                    deliveryCharge: roundMoney(toNumber(orderTotals._sum.deliveryCharge)),
                },
                dailySales: Array.from(dailySales.entries()).map(([date, data]) => ({
                    date,
                    revenue: data.revenue,
                    transactions: data.transactions,
                })),
                paymentMethods,
                dateRange: getDateRangeResponse(range),
            },
        });
    }
    catch (error) {
        handleReportError(res, error, next, "Sales report");
    }
};
// -----------------------------------------------------------------------------
// 3. ORDERS REPORT
// GET /api/admin/reports/orders
// -----------------------------------------------------------------------------
export const getAdminOrdersReport = async (req, res, next) => {
    try {
        const range = getDateRange(req);
        const createdAt = getDateWhere(range);
        const [orders, totalMatchingOrders, statusBreakdown, fulfillmentBreakdown] = await Promise.all([
            prisma.order.findMany({
                where: { createdAt },
                select: {
                    id: true,
                    orderNumber: true,
                    status: true,
                    fulfillmentType: true,
                    totalAmount: true,
                    createdAt: true,
                    user: {
                        select: {
                            name: true,
                            email: true,
                        },
                    },
                },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                take: REPORT_RECORD_LIMIT,
            }),
            prisma.order.count({
                where: { createdAt },
            }),
            prisma.order.groupBy({
                by: ["status"],
                where: { createdAt },
                _count: {
                    _all: true,
                },
            }),
            prisma.order.groupBy({
                by: ["fulfillmentType"],
                where: { createdAt },
                _count: {
                    _all: true,
                },
                _sum: {
                    totalAmount: true,
                },
            }),
        ]);
        return res.status(200).json({
            success: true,
            orders: {
                totalOrders: totalMatchingOrders,
                totalMatchingOrders,
                returnedOrders: orders.length,
                statusBreakdown: VALID_ORDER_STATUSES.map((status) => ({
                    status,
                    count: statusBreakdown.find((item) => item.status === status)?._count
                        ._all ?? 0,
                })),
                fulfillmentBreakdown: VALID_FULFILLMENT_TYPES.map((type) => {
                    const item = fulfillmentBreakdown.find((entry) => entry.fulfillmentType === type);
                    return {
                        fulfillmentType: type,
                        count: item?._count._all ?? 0,
                        totalAmount: roundMoney(toNumber(item?._sum.totalAmount)),
                    };
                }),
                recentOrders: orders.map((order) => ({
                    id: order.id,
                    orderNumber: order.orderNumber,
                    customerName: order.user.name,
                    customerEmail: order.user.email,
                    status: order.status,
                    fulfillmentType: order.fulfillmentType,
                    totalAmount: toNumber(order.totalAmount),
                    createdAt: order.createdAt,
                })),
                dateRange: getDateRangeResponse(range),
            },
        });
    }
    catch (error) {
        handleReportError(res, error, next, "Orders report");
    }
};
// -----------------------------------------------------------------------------
// 4. INVENTORY REPORT
// GET /api/admin/reports/inventory
// -----------------------------------------------------------------------------
export const getAdminInventoryReport = async (_req, res, next) => {
    try {
        const inventory = await prisma.inventory.findMany({
            where: {
                product: {
                    isActive: true,
                },
            },
            select: {
                quantity: true,
                minStock: true,
                product: {
                    select: {
                        id: true,
                        name: true,
                        sku: true,
                        unit: true,
                        costPrice: true,
                        price: true,
                    },
                },
            },
            orderBy: [
                {
                    product: {
                        name: "asc",
                    },
                },
                {
                    productId: "asc",
                },
            ],
        });
        let totalQuantity = 0;
        let inventoryValue = 0;
        let productsWithoutCostPrice = 0;
        let lowStockCount = 0;
        let outOfStockCount = 0;
        const records = inventory.map((item) => {
            const quantity = toNumber(item.quantity);
            const minStock = toNumber(item.minStock);
            const costPrice = item.product.costPrice === null
                ? null
                : toNumber(item.product.costPrice);
            totalQuantity += quantity;
            if (quantity <= 0) {
                outOfStockCount += 1;
            }
            else if (quantity <= minStock) {
                lowStockCount += 1;
            }
            if (costPrice === null) {
                productsWithoutCostPrice += 1;
            }
            const stockValue = costPrice === null ? null : roundMoney(quantity * costPrice);
            if (stockValue !== null) {
                inventoryValue += stockValue;
            }
            return {
                productId: item.product.id,
                name: item.product.name,
                sku: item.product.sku,
                unit: item.product.unit,
                quantity,
                minStock,
                costPrice,
                sellingPrice: toNumber(item.product.price),
                stockValue,
                stockStatus: quantity <= 0
                    ? "OUT_OF_STOCK"
                    : quantity <= minStock
                        ? "LOW_STOCK"
                        : "IN_STOCK",
            };
        });
        return res.status(200).json({
            success: true,
            inventory: {
                totalProducts: records.length,
                totalQuantity: roundMoney(totalQuantity),
                inventoryValue: roundMoney(inventoryValue),
                productsWithoutCostPrice,
                lowStockCount,
                outOfStockCount,
                records,
            },
        });
    }
    catch (error) {
        handleReportError(res, error, next, "Inventory report");
    }
};
// -----------------------------------------------------------------------------
// 5. PURCHASES REPORT
// GET /api/admin/reports/purchases
// -----------------------------------------------------------------------------
export const getAdminPurchasesReport = async (req, res, next) => {
    try {
        const range = getDateRange(req);
        const createdAt = getDateWhere(range);
        const [purchases, totalMatchingPurchases, statusBreakdown, supplierBreakdown,] = await Promise.all([
            prisma.purchase.findMany({
                where: { createdAt },
                select: {
                    id: true,
                    purchaseNumber: true,
                    status: true,
                    totalAmount: true,
                    createdAt: true,
                    supplier: {
                        select: {
                            id: true,
                            name: true,
                        },
                    },
                    items: {
                        select: {
                            quantity: true,
                        },
                    },
                },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                take: REPORT_RECORD_LIMIT,
            }),
            prisma.purchase.count({
                where: { createdAt },
            }),
            prisma.purchase.groupBy({
                by: ["status"],
                where: { createdAt },
                _count: {
                    _all: true,
                },
                _sum: {
                    totalAmount: true,
                },
            }),
            prisma.purchase.groupBy({
                by: ["supplierId"],
                where: {
                    createdAt,
                    status: PurchaseStatus.RECEIVED,
                },
                _count: {
                    _all: true,
                },
                _sum: {
                    totalAmount: true,
                },
            }),
        ]);
        const supplierIds = supplierBreakdown.map((item) => item.supplierId);
        const suppliers = supplierIds.length > 0
            ? await prisma.supplier.findMany({
                where: {
                    id: {
                        in: supplierIds,
                    },
                },
                select: {
                    id: true,
                    name: true,
                },
            })
            : [];
        const supplierMap = new Map(suppliers.map((supplier) => [supplier.id, supplier.name]));
        return res.status(200).json({
            success: true,
            purchases: {
                totalPurchases: totalMatchingPurchases,
                totalMatchingPurchases,
                returnedPurchases: purchases.length,
                statusBreakdown: Object.values(PurchaseStatus).map((status) => {
                    const item = statusBreakdown.find((entry) => entry.status === status);
                    return {
                        status,
                        count: item?._count._all ?? 0,
                        totalAmount: roundMoney(toNumber(item?._sum.totalAmount)),
                    };
                }),
                receivedPurchaseAmount: roundMoney(supplierBreakdown.reduce((total, item) => total + toNumber(item._sum.totalAmount), 0)),
                supplierBreakdown: supplierBreakdown.map((item) => ({
                    supplierId: item.supplierId,
                    supplierName: supplierMap.get(item.supplierId) ?? "Unknown",
                    purchaseCount: item._count._all,
                    totalAmount: roundMoney(toNumber(item._sum.totalAmount)),
                })),
                recentPurchases: purchases.map((purchase) => ({
                    id: purchase.id,
                    purchaseNumber: purchase.purchaseNumber,
                    supplier: purchase.supplier.name,
                    status: purchase.status,
                    totalAmount: toNumber(purchase.totalAmount),
                    totalItems: purchase.items.length,
                    totalQuantity: roundMoney(purchase.items.reduce((total, item) => total + toNumber(item.quantity), 0)),
                    createdAt: purchase.createdAt,
                })),
                dateRange: getDateRangeResponse(range),
            },
        });
    }
    catch (error) {
        handleReportError(res, error, next, "Purchases report");
    }
};
// -----------------------------------------------------------------------------
// 6. CUSTOMERS REPORT
// GET /api/admin/reports/customers
// -----------------------------------------------------------------------------
export const getAdminCustomersReport = async (req, res, next) => {
    try {
        const range = getDateRange(req);
        const createdAt = getDateWhere(range);
        const customerWhere = {
            role: UserRole.CUSTOMER,
            createdAt,
        };
        const [customers, totalMatchingCustomers, totalActiveCustomers, spendingResult,] = await Promise.all([
            prisma.user.findMany({
                where: customerWhere,
                select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                    isActive: true,
                    createdAt: true,
                    orders: {
                        where: {
                            status: {
                                not: OrderStatus.CANCELLED,
                            },
                        },
                        select: {
                            payments: {
                                where: {
                                    status: {
                                        in: SUCCESSFUL_PAYMENT_STATUSES,
                                    },
                                },
                                select: {
                                    amount: true,
                                },
                            },
                        },
                    },
                },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                take: REPORT_RECORD_LIMIT,
            }),
            prisma.user.count({
                where: customerWhere,
            }),
            prisma.user.count({
                where: {
                    ...customerWhere,
                    isActive: true,
                },
            }),
            prisma.payment.aggregate({
                where: {
                    status: {
                        in: SUCCESSFUL_PAYMENT_STATUSES,
                    },
                    order: {
                        status: {
                            not: OrderStatus.CANCELLED,
                        },
                        user: customerWhere,
                    },
                },
                _sum: {
                    amount: true,
                },
            }),
        ]);
        const customerRecords = customers.map((customer) => {
            const orderCount = customer.orders.length;
            const totalSpending = roundMoney(customer.orders.reduce((total, order) => total +
                order.payments.reduce((paymentTotal, payment) => paymentTotal + toNumber(payment.amount), 0), 0));
            return {
                id: customer.id,
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
                isActive: customer.isActive,
                registeredAt: customer.createdAt,
                orderCount,
                totalSpending,
            };
        });
        const totalSpending = roundMoney(toNumber(spendingResult._sum.amount));
        return res.status(200).json({
            success: true,
            customers: {
                totalCustomers: totalMatchingCustomers,
                activeCustomers: totalActiveCustomers,
                inactiveCustomers: totalMatchingCustomers - totalActiveCustomers,
                totalSpending,
                averageSpending: totalMatchingCustomers > 0
                    ? roundMoney(totalSpending / totalMatchingCustomers)
                    : 0,
                returnedCustomers: customers.length,
                records: customerRecords,
                dateRange: getDateRangeResponse(range),
            },
        });
    }
    catch (error) {
        handleReportError(res, error, next, "Customers report");
    }
};
