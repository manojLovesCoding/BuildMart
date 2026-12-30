"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

type DateRange = {
  startDate: string | null;
  endDate: string | null;
};

type OverviewData = {
  totalOrders: number;
  cancelledOrders: number;
  totalCustomers: number;
  newCustomers: number;
  totalPurchases: number;
  receivedPurchases: number;
  revenue: number;
  receivedPurchaseAmount: number;
  dateRange: DateRange;
};

type DailySale = {
  date: string;
  revenue: number;
  transactions: number;
};

type PaymentMethodSummary = {
  method: string;
  transactionCount: number;
  revenue: number;
};

type SalesData = {
  totalRevenue: number;
  totalTransactions: number;
  averageTransactionValue: number;
  orderFinancials: {
    subtotal: number;
    taxAmount: number;
    deliveryCharge: number;
  };
  dailySales: DailySale[];
  paymentMethods: PaymentMethodSummary[];
  dateRange: DateRange;
};

type OrderStatusSummary = {
  status: string;
  count: number;
};

type FulfillmentSummary = {
  fulfillmentType: string;
  count: number;
  totalAmount: number;
};

type RecentOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  status: string;
  fulfillmentType: string;
  totalAmount: number;
  createdAt: string;
};

type OrdersData = {
  totalOrders: number;
  totalMatchingOrders: number;
  statusBreakdown: OrderStatusSummary[];
  fulfillmentBreakdown: FulfillmentSummary[];
  recentOrders: RecentOrder[];
  dateRange: DateRange;
};

type InventoryRecord = {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  minStock: number;
  costPrice: number | null;
  sellingPrice: number;
  stockValue: number | null;
  stockStatus: "OUT_OF_STOCK" | "LOW_STOCK" | "IN_STOCK";
};

type InventoryData = {
  totalProducts: number;
  totalQuantity: number;
  inventoryValue: number;
  productsWithoutCostPrice: number;
  lowStockCount: number;
  outOfStockCount: number;
  records: InventoryRecord[];
};

type PurchaseStatusSummary = {
  status: string;
  count: number;
  totalAmount: number;
};

type SupplierSummary = {
  supplierId: string;
  supplierName: string;
  purchaseCount: number;
  totalAmount: number;
};

type RecentPurchase = {
  id: string;
  purchaseNumber: string;
  supplier: string;
  status: string;
  totalAmount: number;
  totalItems: number;
  totalQuantity: number;
  createdAt: string;
};

type PurchasesData = {
  totalPurchases: number;
  statusBreakdown: PurchaseStatusSummary[];
  receivedPurchaseAmount: number;
  supplierBreakdown: SupplierSummary[];
  recentPurchases: RecentPurchase[];
  dateRange: DateRange;
};

type CustomerRecord = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  registeredAt: string;
  orderCount: number;
  totalSpending: number;
};

type CustomersData = {
  totalCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
  totalSpending: number;
  averageSpending: number;
  records: CustomerRecord[];
  dateRange: DateRange;
};

type ReportResponse<T> = {
  success: boolean;
  [key: string]: unknown;
} & T;

type ReportsState = {
  overview: OverviewData | null;
  sales: SalesData | null;
  orders: OrdersData | null;
  inventory: InventoryData | null;
  purchases: PurchasesData | null;
  customers: CustomersData | null;
};

const initialReports: ReportsState = {
  overview: null,
  sales: null,
  orders: null,
  inventory: null,
  purchases: null,
  customers: null,
};

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 3,
  }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatDateShort(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
  }).format(new Date(`${value}T00:00:00`));
}

function formatLabel(value: string) {
  return value.replaceAll("_", " ");
}

function getStatusStyle(status: string) {
  switch (status) {
    case "DELIVERED":
    case "COLLECTED":
    case "RECEIVED":
    case "PAID":
    case "COD_COLLECTED":
    case "ACTIVE":
      return "bg-green-100 text-green-700";

    case "PROCESSING":
    case "CONFIRMED":
    case "PACKED":
    case "ORDERED":
      return "bg-blue-100 text-blue-700";

    case "SHIPPED":
    case "READY_FOR_PICKUP":
      return "bg-purple-100 text-purple-700";

    case "CANCELLED":
    case "OUT_OF_STOCK":
    case "INACTIVE":
      return "bg-red-100 text-red-700";

    case "DRAFT":
    case "PENDING":
      return "bg-amber-100 text-amber-700";

    case "IN_STOCK":
      return "bg-green-100 text-green-700";

    case "LOW_STOCK":
      return "bg-amber-100 text-amber-700";

    default:
      return "bg-stone-100 text-stone-600";
  }
}

function buildDateQuery(startDate: string, endDate: string) {
  const params = new URLSearchParams();

  if (startDate) {
    params.set("startDate", startDate);
  }

  if (endDate) {
    params.set("endDate", endDate);
  }

  const query = params.toString();

  return query ? `?${query}` : "";
}

function isValidDateRange(startDate: string, endDate: string) {
  if (!startDate || !endDate) return true;

  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start > end
  ) {
    return false;
  }

  const days = (end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000);

  return days <= 366;
}

function downloadCSV(
  filename: string,
  headers: string[],
  rows: (string | number | null)[][],
) {
  const escapeCell = (value: string | number | null) => {
    const text = value === null ? "" : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  };

  const content = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ].join("\r\n");

  const blob = new Blob(["\uFEFF", content], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function getBarWidth(value: number, maximum: number) {
  if (maximum <= 0 || value <= 0) {
    return "0%";
  }

  return `${Math.max((value / maximum) * 100, 2)}%`;
}

// -----------------------------------------------------------------------------
// Reusable components
// -----------------------------------------------------------------------------

function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <div>
        <h3 className="text-lg font-bold text-stone-900">{title}</h3>
        <p className="mt-1 text-sm text-stone-500">{description}</p>
      </div>

      {action}
    </div>
  );
}

function StatCard({
  title,
  value,
  description,
  icon: Icon,
  iconStyle,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
  iconStyle: string;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div
        className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconStyle}`}
      >
        <Icon size={21} />
      </div>

      <p className="mt-5 text-sm font-medium text-stone-500">{title}</p>

      <p className="mt-1 break-words text-2xl font-bold text-stone-900">
        {value}
      </p>

      <p className="mt-2 text-xs text-stone-400">{description}</p>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-stone-200 px-5 py-10 text-center">
      <Activity size={25} className="mx-auto text-stone-300" />
      <p className="mt-3 text-sm text-stone-500">{message}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(status)}`}
    >
      {formatLabel(status)}
    </span>
  );
}

// -----------------------------------------------------------------------------
// Main page
// -----------------------------------------------------------------------------

export default function AdminReportsPage() {
  const [reports, setReports] = useState<ReportsState>(initialReports);

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ---------------------------------------------------------------------------
  // Report fetching
  // ---------------------------------------------------------------------------

  const activeRequestRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const loadReports = useCallback(
    async (fromDate: string, toDate: string, showLoading = true) => {
      activeRequestRef.current?.abort();

      const controller = new AbortController();
      activeRequestRef.current = controller;

      const requestId = ++requestIdRef.current;

      if (showLoading) {
        setLoading(true);
      }

      setError(null);

      try {
        const query = buildDateQuery(fromDate, toDate);

        const requestOptions = {
          signal: controller.signal,
        };

        const [
          overviewResponse,
          salesResponse,
          ordersResponse,
          inventoryResponse,
          purchasesResponse,
          customersResponse,
        ] = await Promise.all([
          apiRequest<ReportResponse<{ overview: OverviewData }>>(
            `/admin/reports/overview${query}`,
            requestOptions,
          ),

          apiRequest<ReportResponse<{ sales: SalesData }>>(
            `/admin/reports/sales${query}`,
            requestOptions,
          ),

          apiRequest<ReportResponse<{ orders: OrdersData }>>(
            `/admin/reports/orders${query}`,
            requestOptions,
          ),

          apiRequest<ReportResponse<{ inventory: InventoryData }>>(
            "/admin/reports/inventory",
            requestOptions,
          ),

          apiRequest<ReportResponse<{ purchases: PurchasesData }>>(
            `/admin/reports/purchases${query}`,
            requestOptions,
          ),

          apiRequest<ReportResponse<{ customers: CustomersData }>>(
            `/admin/reports/customers${query}`,
            requestOptions,
          ),
        ]);

        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }

        setReports({
          overview: overviewResponse.overview,
          sales: salesResponse.sales,
          orders: ordersResponse.orders,
          inventory: inventoryResponse.inventory,
          purchases: purchasesResponse.purchases,
          customers: customersResponse.customers,
        });
      } catch (err) {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load reports. Please try again.",
        );
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setLoading(false);
          activeRequestRef.current = null;
        }
      }
    },
    [],
  );

  // Initial report loading and request cleanup.
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadReports("", "");
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
      activeRequestRef.current?.abort();
      requestIdRef.current += 1;
    };
  }, [loadReports]);

  const fetchReports = useCallback(() => {
    void loadReports(startDate, endDate);
  }, [loadReports, startDate, endDate]);

  const handleApplyFilters = () => {
    if (!isValidDateRange(startDate, endDate)) {
      setError("Please select a valid date range of no more than 366 days.");
      return;
    }

    fetchReports();
  };

  const handleClearFilters = () => {
    setStartDate("");
    setEndDate("");
    void loadReports("", "");
  };

  // ---------------------------------------------------------------------------
  // Report data
  // ---------------------------------------------------------------------------

  const overview = reports.overview;
  const sales = reports.sales;
  const orders = reports.orders;
  const inventory = reports.inventory;
  const purchases = reports.purchases;
  const customers = reports.customers;

  const maxDailyRevenue = Math.max(
    ...(sales?.dailySales.map((item) => item.revenue) ?? [0]),
    1,
  );

  const maxOrderCount = Math.max(
    ...(orders?.statusBreakdown.map((item) => item.count) ?? [0]),
    1,
  );

  const maxPurchaseAmount = Math.max(
    ...(purchases?.supplierBreakdown.map((item) => item.totalAmount) ?? [0]),
    1,
  );

  // ---------------------------------------------------------------------------
  // CSV exports
  // ---------------------------------------------------------------------------

  const exportSales = () => {
    if (!sales) return;

    downloadCSV(
      "buildmart-sales-report.csv",
      ["Date", "Revenue", "Transactions"],
      sales.dailySales.map((item) => [
        item.date,
        item.revenue,
        item.transactions,
      ]),
    );
  };

  const exportOrders = () => {
    if (!orders) return;

    downloadCSV(
      "buildmart-orders-report.csv",
      [
        "Order Number",
        "Customer",
        "Email",
        "Status",
        "Fulfillment",
        "Amount",
        "Date",
      ],
      orders.recentOrders.map((item) => [
        item.orderNumber,
        item.customerName,
        item.customerEmail,
        item.status,
        item.fulfillmentType,
        item.totalAmount,
        item.createdAt,
      ]),
    );
  };

  const exportInventory = () => {
    if (!inventory) return;

    downloadCSV(
      "buildmart-inventory-report.csv",
      [
        "Product",
        "SKU",
        "Unit",
        "Quantity",
        "Minimum Stock",
        "Cost Price",
        "Selling Price",
        "Stock Value",
        "Stock Status",
      ],
      inventory.records.map((item) => [
        item.name,
        item.sku,
        item.unit,
        item.quantity,
        item.minStock,
        item.costPrice,
        item.sellingPrice,
        item.stockValue,
        item.stockStatus,
      ]),
    );
  };

  const exportPurchases = () => {
    if (!purchases) return;

    downloadCSV(
      "buildmart-purchases-report.csv",
      [
        "Purchase Number",
        "Supplier",
        "Status",
        "Amount",
        "Total Items",
        "Total Quantity",
        "Date",
      ],
      purchases.recentPurchases.map((item) => [
        item.purchaseNumber,
        item.supplier,
        item.status,
        item.totalAmount,
        item.totalItems,
        item.totalQuantity,
        item.createdAt,
      ]),
    );
  };

  const exportCustomers = () => {
    if (!customers) return;

    downloadCSV(
      "buildmart-customers-report.csv",
      [
        "Name",
        "Email",
        "Phone",
        "Account Status",
        "Registered Date",
        "Orders",
        "Total Spending",
      ],
      customers.records.map((item) => [
        item.name,
        item.email,
        item.phone,
        item.isActive ? "ACTIVE" : "INACTIVE",
        item.registeredAt,
        item.orderCount,
        item.totalSpending,
      ]),
    );
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-8">
      {/* Page heading */}

      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
              <Activity size={21} />
            </div>

            <h2 className="text-2xl font-bold text-stone-900">
              Reports & Analytics
            </h2>
          </div>

          <p className="mt-2 text-sm text-stone-500">
            Monitor sales, orders, inventory, purchases and customer
            performance.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchReports}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh reports
        </button>
      </section>

      {/* Date filters */}

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <CalendarDays size={19} className="text-orange-600" />
          <h3 className="font-bold text-stone-900">Report date range</h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <div>
            <label
              htmlFor="report-start-date"
              className="mb-2 block text-sm font-medium text-stone-600"
            >
              Start date
            </label>

            <input
              id="report-start-date"
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
              className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <div>
            <label
              htmlFor="report-end-date"
              className="mb-2 block text-sm font-medium text-stone-600"
            >
              End date
            </label>

            <input
              id="report-end-date"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
              className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <button
            type="button"
            onClick={handleApplyFilters}
            disabled={loading || !isValidDateRange(startDate, endDate)}
            className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
          >
            Apply filters
          </button>

          <button
            type="button"
            onClick={handleClearFilters}
            disabled={loading || (!startDate && !endDate)}
            className="rounded-lg border border-stone-200 bg-white px-5 py-2.5 text-sm font-semibold text-stone-600 transition hover:bg-stone-50 disabled:opacity-50"
          >
            Clear filters
          </button>
        </div>

        <p className="mt-3 text-xs text-stone-400">
          Maximum date range: 366 days. Leave both dates empty to view all
          available records. Inventory shows current stock regardless of date
          selection.
        </p>
      </section>

      {/* Error state */}

      {error && (
        <section
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="font-semibold text-red-800">
                Unable to load reports
              </p>

              <p className="mt-1 text-sm text-red-700">{error}</p>
            </div>

            <button
              type="button"
              onClick={fetchReports}
              disabled={loading}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
            >
              Try again
            </button>
          </div>
        </section>
      )}

      {/* Loading state */}

      {loading && !overview && (
        <section className="rounded-xl border border-stone-200 bg-white p-8 text-center">
          <RefreshCw
            size={25}
            className="mx-auto animate-spin text-orange-600"
          />

          <p className="mt-3 text-sm font-medium text-stone-600">
            Loading BuildMart reports...
          </p>
        </section>
      )}

      {/* Overview */}

      <section className="space-y-4">
        <SectionHeading
          title="Business overview"
          description="Key business figures for the selected reporting period."
        />

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Successful Revenue"
            value={overview ? formatCurrency(overview.revenue) : "—"}
            description="PAID and COD collected payments"
            icon={IndianRupee}
            iconStyle="bg-orange-100 text-orange-700"
          />

          <StatCard
            title="Total Orders"
            value={overview ? formatNumber(overview.totalOrders) : "—"}
            description={`${formatNumber(overview?.cancelledOrders ?? 0)} cancelled orders`}
            icon={ShoppingCart}
            iconStyle="bg-blue-100 text-blue-700"
          />

          <StatCard
            title="Total Customers"
            value={overview ? formatNumber(overview.totalCustomers) : "—"}
            description={`${formatNumber(overview?.newCustomers ?? 0)} newly registered in period`}
            icon={Users}
            iconStyle="bg-purple-100 text-purple-700"
          />

          <StatCard
            title="Received Purchases"
            value={
              overview ? formatCurrency(overview.receivedPurchaseAmount) : "—"
            }
            description={`${formatNumber(overview?.receivedPurchases ?? 0)} purchases received`}
            icon={Package}
            iconStyle="bg-green-100 text-green-700"
          />
        </div>
      </section>

      {/* Sales analytics */}

      <section className="space-y-4">
        <SectionHeading
          title="Sales analytics"
          description="Revenue trends and payment collection breakdown."
          action={
            <button
              type="button"
              onClick={exportSales}
              disabled={!sales}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-stone-600 transition hover:bg-stone-50 disabled:opacity-50"
            >
              <ArrowDownToLine size={16} />
              Export CSV
            </button>
          }
        />

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard
            title="Successful Revenue"
            value={sales ? formatCurrency(sales.totalRevenue) : "—"}
            description="Collected payment transactions"
            icon={Wallet}
            iconStyle="bg-orange-100 text-orange-700"
          />

          <StatCard
            title="Transactions"
            value={sales ? formatNumber(sales.totalTransactions) : "—"}
            description="Successful payment transactions"
            icon={CreditCard}
            iconStyle="bg-blue-100 text-blue-700"
          />

          <StatCard
            title="Average Transaction"
            value={sales ? formatCurrency(sales.averageTransactionValue) : "—"}
            description="Average successful payment amount"
            icon={IndianRupee}
            iconStyle="bg-purple-100 text-purple-700"
          />
        </div>

        <div className="grid gap-5 xl:grid-cols-3">
          {/* Daily sales */}

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm xl:col-span-2">
            <div className="mb-5">
              <h3 className="font-bold text-stone-900">Daily revenue</h3>

              <p className="mt-1 text-xs text-stone-500">
                Revenue grouped by successful payment creation date.
              </p>
            </div>

            {sales?.dailySales.length ? (
              <div className="space-y-4">
                {sales.dailySales.map((item) => (
                  <div
                    key={item.date}
                    className="grid grid-cols-[76px_1fr] items-center gap-3"
                  >
                    <span className="text-xs font-medium text-stone-500">
                      {formatDateShort(item.date)}
                    </span>

                    <div>
                      <div className="mb-1 flex justify-between gap-2">
                        <span className="text-xs font-semibold text-stone-700">
                          {formatCurrency(item.revenue)}
                        </span>

                        <span className="text-xs text-stone-400">
                          {item.transactions} transactions
                        </span>
                      </div>

                      <div className="h-3 overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-orange-500 transition-all"
                          style={{
                            width: getBarWidth(item.revenue, maxDailyRevenue),
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState message="No sales transactions found for this period." />
            )}
          </div>

          {/* Payment methods */}

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h3 className="font-bold text-stone-900">Payment methods</h3>

            <p className="mt-1 text-xs text-stone-500">
              Successful payment collection by method.
            </p>

            <div className="mt-5 space-y-5">
              {sales?.paymentMethods.length ? (
                sales.paymentMethods.map((item) => (
                  <div key={item.method}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-stone-700">
                        {item.method}
                      </span>

                      <span className="text-sm font-bold text-stone-900">
                        {formatCurrency(item.revenue)}
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-stone-400">
                      {item.transactionCount} transactions
                    </p>
                  </div>
                ))
              ) : (
                <EmptyState message="No payment data available." />
              )}
            </div>

            <div className="mt-6 border-t border-stone-100 pt-4">
              <p className="text-xs font-medium text-stone-500">
                Order financial breakdown
              </p>

              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-stone-500">Subtotal</span>
                  <span className="font-medium text-stone-800">
                    {formatCurrency(sales?.orderFinancials.subtotal ?? 0)}
                  </span>
                </div>

                <div className="flex justify-between gap-2">
                  <span className="text-stone-500">Tax</span>
                  <span className="font-medium text-stone-800">
                    {formatCurrency(sales?.orderFinancials.taxAmount ?? 0)}
                  </span>
                </div>

                <div className="flex justify-between gap-2">
                  <span className="text-stone-500">Delivery</span>
                  <span className="font-medium text-stone-800">
                    {formatCurrency(sales?.orderFinancials.deliveryCharge ?? 0)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Orders analytics */}

      <section className="space-y-4">
        <SectionHeading
          title="Order analytics"
          description="Order status, fulfillment methods and recent activity."
          action={
            <button
              type="button"
              onClick={exportOrders}
              disabled={!orders}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-stone-600 transition hover:bg-stone-50 disabled:opacity-50"
            >
              <ArrowDownToLine size={16} />
              Export CSV
            </button>
          }
        />

        <div className="grid gap-5 xl:grid-cols-2">
          {/* Order status */}

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h3 className="font-bold text-stone-900">Orders by status</h3>

            <p className="mt-1 text-xs text-stone-500">
              Distribution of orders in the selected period.
            </p>

            <div className="mt-5 space-y-4">
              {orders?.statusBreakdown.map((item) => (
                <div key={item.status}>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <StatusBadge status={item.status} />

                    <span className="text-sm font-bold text-stone-800">
                      {formatNumber(item.count)}
                    </span>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-orange-500"
                      style={{
                        width: getBarWidth(item.count, maxOrderCount),
                      }}
                    />
                  </div>
                </div>
              ))}

              {!orders?.statusBreakdown.length && (
                <EmptyState message="No order status data available." />
              )}
            </div>

            <div className="mt-5 border-t border-stone-100 pt-4">
              <p className="text-xs text-stone-500">Total matching orders</p>

              <p className="mt-1 text-2xl font-bold text-stone-900">
                {formatNumber(orders?.totalMatchingOrders ?? 0)}
              </p>
            </div>
          </div>

          {/* Fulfillment */}

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h3 className="font-bold text-stone-900">Fulfillment breakdown</h3>

            <p className="mt-1 text-xs text-stone-500">
              Home delivery versus store pickup.
            </p>

            <div className="mt-5 space-y-4">
              {orders?.fulfillmentBreakdown.map((item) => {
                const Icon =
                  item.fulfillmentType === "HOME_DELIVERY"
                    ? Truck
                    : ShoppingBag;

                return (
                  <div
                    key={item.fulfillmentType}
                    className="rounded-xl border border-stone-100 p-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
                        <Icon size={19} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-stone-800">
                          {formatLabel(item.fulfillmentType)}
                        </p>

                        <p className="mt-1 text-xs text-stone-400">
                          {formatNumber(item.count)} orders
                        </p>
                      </div>

                      <p className="text-right text-sm font-bold text-stone-900">
                        {formatCurrency(item.totalAmount)}
                      </p>
                    </div>
                  </div>
                );
              })}

              {!orders?.fulfillmentBreakdown.length && (
                <EmptyState message="No fulfillment data available." />
              )}
            </div>
          </div>
        </div>

        {/* Recent orders table */}

        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="border-b border-stone-100 p-5">
            <h3 className="font-bold text-stone-900">Recent orders</h3>

            <p className="mt-1 text-xs text-stone-500">
              Latest matching orders, up to 500 records.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-stone-50 text-xs text-stone-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Order</th>
                  <th className="px-5 py-4 font-semibold">Customer</th>
                  <th className="px-5 py-4 font-semibold">Date</th>
                  <th className="px-5 py-4 font-semibold">Fulfillment</th>
                  <th className="px-5 py-4 font-semibold">Amount</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-100">
                {orders?.recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-stone-50">
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-stone-800">
                      {order.orderNumber}
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-medium text-stone-700">
                        {order.customerName}
                      </p>

                      <p className="mt-1 text-xs text-stone-400">
                        {order.customerEmail}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-stone-500">
                      {formatDate(order.createdAt)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-stone-600">
                      {formatLabel(order.fulfillmentType)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-stone-800">
                      {formatCurrency(order.totalAmount)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <StatusBadge status={order.status} />
                    </td>
                  </tr>
                ))}

                {!orders?.recentOrders.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-stone-400"
                    >
                      No orders found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Inventory analytics */}

      <section className="space-y-4">
        <SectionHeading
          title="Inventory analytics"
          description="Current inventory levels and stock valuation."
          action={
            <button
              type="button"
              onClick={exportInventory}
              disabled={!inventory}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-stone-600 transition hover:bg-stone-50 disabled:opacity-50"
            >
              <ArrowDownToLine size={16} />
              Export CSV
            </button>
          }
        />

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Inventory Value"
            value={inventory ? formatCurrency(inventory.inventoryValue) : "—"}
            description="Based on available product cost prices"
            icon={IndianRupee}
            iconStyle="bg-orange-100 text-orange-700"
          />

          <StatCard
            title="Total Products"
            value={inventory ? formatNumber(inventory.totalProducts) : "—"}
            description="Active products with inventory records"
            icon={Package}
            iconStyle="bg-blue-100 text-blue-700"
          />

          <StatCard
            title="Low Stock"
            value={inventory ? formatNumber(inventory.lowStockCount) : "—"}
            description="Products at or below minimum stock"
            icon={AlertTriangle}
            iconStyle="bg-amber-100 text-amber-700"
          />

          <StatCard
            title="Out of Stock"
            value={inventory ? formatNumber(inventory.outOfStockCount) : "—"}
            description="Products with zero or negative stock"
            icon={XCircle}
            iconStyle="bg-red-100 text-red-700"
          />
        </div>

        {inventory && inventory.productsWithoutCostPrice > 0 && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle
              size={19}
              className="mt-0.5 shrink-0 text-amber-600"
            />

            <div>
              <p className="text-sm font-semibold text-amber-800">
                Missing product cost prices
              </p>

              <p className="mt-1 text-xs text-amber-700">
                {inventory.productsWithoutCostPrice} products have no cost
                price. Their stock value is excluded from the inventory
                valuation.
              </p>
            </div>
          </div>
        )}

        {/* Inventory table */}

        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="border-b border-stone-100 p-5">
            <h3 className="font-bold text-stone-900">
              Stock valuation details
            </h3>

            <p className="mt-1 text-xs text-stone-500">
              Current quantity, cost price and stock value for active products.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-stone-50 text-xs text-stone-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Product</th>
                  <th className="px-5 py-4 font-semibold">SKU</th>
                  <th className="px-5 py-4 font-semibold">Quantity</th>
                  <th className="px-5 py-4 font-semibold">Minimum</th>
                  <th className="px-5 py-4 font-semibold">Cost Price</th>
                  <th className="px-5 py-4 font-semibold">Stock Value</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-100">
                {inventory?.records.map((item) => (
                  <tr key={item.productId} className="hover:bg-stone-50">
                    <td className="px-5 py-4 font-semibold text-stone-800">
                      {item.name}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-stone-500">
                      {item.sku}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-medium text-stone-800">
                      {formatQuantity(item.quantity)} {item.unit}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-stone-500">
                      {formatQuantity(item.minStock)} {item.unit}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-stone-600">
                      {item.costPrice === null
                        ? "Not set"
                        : formatCurrency(item.costPrice)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-stone-800">
                      {item.stockValue === null
                        ? "Not available"
                        : formatCurrency(item.stockValue)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <StatusBadge status={item.stockStatus} />
                    </td>
                  </tr>
                ))}

                {!inventory?.records.length && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-stone-400"
                    >
                      No inventory records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Purchase analytics */}

      <section className="space-y-4">
        <SectionHeading
          title="Purchase analytics"
          description="Supplier purchases, received amounts and purchase status."
          action={
            <button
              type="button"
              onClick={exportPurchases}
              disabled={!purchases}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-stone-600 transition hover:bg-stone-50 disabled:opacity-50"
            >
              <ArrowDownToLine size={16} />
              Export CSV
            </button>
          }
        />

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard
            title="Total Purchases"
            value={purchases ? formatNumber(purchases.totalPurchases) : "—"}
            description="Purchases created in selected period"
            icon={ShoppingBag}
            iconStyle="bg-blue-100 text-blue-700"
          />

          <StatCard
            title="Received Amount"
            value={
              purchases ? formatCurrency(purchases.receivedPurchaseAmount) : "—"
            }
            description="Total value of received purchases"
            icon={IndianRupee}
            iconStyle="bg-green-100 text-green-700"
          />

          <StatCard
            title="Received Purchases"
            value={
              purchases
                ? formatNumber(
                    purchases.statusBreakdown.find(
                      (item) => item.status === "RECEIVED",
                    )?.count ?? 0,
                  )
                : "—"
            }
            description="Successfully received purchase records"
            icon={CheckCircle2}
            iconStyle="bg-purple-100 text-purple-700"
          />
        </div>

        <div className="grid gap-5 xl:grid-cols-2">
          {/* Purchase status */}

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h3 className="font-bold text-stone-900">
              Purchase status breakdown
            </h3>

            <p className="mt-1 text-xs text-stone-500">
              Purchase count and total value by status.
            </p>

            <div className="mt-5 space-y-4">
              {purchases?.statusBreakdown.map((item) => (
                <div
                  key={item.status}
                  className="rounded-xl border border-stone-100 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={item.status} />

                    <span className="text-sm font-bold text-stone-800">
                      {item.count} purchases
                    </span>
                  </div>

                  <p className="mt-2 text-sm font-semibold text-stone-700">
                    {formatCurrency(item.totalAmount)}
                  </p>
                </div>
              ))}

              {!purchases?.statusBreakdown.length && (
                <EmptyState message="No purchase data available." />
              )}
            </div>
          </div>

          {/* Suppliers */}

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h3 className="font-bold text-stone-900">Supplier performance</h3>

            <p className="mt-1 text-xs text-stone-500">
              Received purchase amounts grouped by supplier.
            </p>

            <div className="mt-5 space-y-5">
              {purchases?.supplierBreakdown.map((item) => (
                <div key={item.supplierId}>
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-stone-800">
                        {item.supplierName}
                      </p>

                      <p className="mt-1 text-xs text-stone-400">
                        {item.purchaseCount} received purchases
                      </p>
                    </div>

                    <p className="whitespace-nowrap text-sm font-bold text-stone-900">
                      {formatCurrency(item.totalAmount)}
                    </p>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-orange-500"
                      style={{
                        width: getBarWidth(item.totalAmount, maxPurchaseAmount),
                      }}
                    />
                  </div>
                </div>
              ))}

              {!purchases?.supplierBreakdown.length && (
                <EmptyState message="No received supplier purchases found." />
              )}
            </div>
          </div>
        </div>

        {/* Recent purchases */}

        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="border-b border-stone-100 p-5">
            <h3 className="font-bold text-stone-900">Recent purchases</h3>

            <p className="mt-1 text-xs text-stone-500">
              Latest matching purchases, up to 500 records.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="bg-stone-50 text-xs text-stone-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Purchase</th>
                  <th className="px-5 py-4 font-semibold">Supplier</th>
                  <th className="px-5 py-4 font-semibold">Items</th>
                  <th className="px-5 py-4 font-semibold">Quantity</th>
                  <th className="px-5 py-4 font-semibold">Amount</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-100">
                {purchases?.recentPurchases.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50">
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-stone-800">
                      {item.purchaseNumber}
                      <p className="mt-1 text-xs font-normal text-stone-400">
                        {formatDate(item.createdAt)}
                      </p>
                    </td>

                    <td className="px-5 py-4 font-medium text-stone-700">
                      {item.supplier}
                    </td>

                    <td className="px-5 py-4 text-stone-600">
                      {item.totalItems}
                    </td>

                    <td className="px-5 py-4 text-stone-600">
                      {formatQuantity(item.totalQuantity)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-stone-800">
                      {formatCurrency(item.totalAmount)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <StatusBadge status={item.status} />
                    </td>
                  </tr>
                ))}

                {!purchases?.recentPurchases.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-stone-400"
                    >
                      No purchases found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Customer analytics */}

      <section className="space-y-4">
        <SectionHeading
          title="Customer analytics"
          description="Customer registrations, account activity and spending."
          action={
            <button
              type="button"
              onClick={exportCustomers}
              disabled={!customers}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-stone-600 transition hover:bg-stone-50 disabled:opacity-50"
            >
              <ArrowDownToLine size={16} />
              Export CSV
            </button>
          }
        />

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Registered Customers"
            value={customers ? formatNumber(customers.totalCustomers) : "—"}
            description="Registered in selected period"
            icon={Users}
            iconStyle="bg-blue-100 text-blue-700"
          />

          <StatCard
            title="Active Customers"
            value={customers ? formatNumber(customers.activeCustomers) : "—"}
            description="Active accounts in selected period"
            icon={CheckCircle2}
            iconStyle="bg-green-100 text-green-700"
          />

          <StatCard
            title="Inactive Customers"
            value={customers ? formatNumber(customers.inactiveCustomers) : "—"}
            description="Inactive accounts in selected period"
            icon={XCircle}
            iconStyle="bg-red-100 text-red-700"
          />

          <StatCard
            title="Average Spending"
            value={customers ? formatCurrency(customers.averageSpending) : "—"}
            description="Average spending per registered customer"
            icon={Wallet}
            iconStyle="bg-orange-100 text-orange-700"
          />
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-bold text-stone-900">Customer spending</h3>

              <p className="mt-1 text-xs text-stone-500">
                Successful payment spending for customers registered in the
                selected period.
              </p>
            </div>

            <p className="text-xl font-bold text-orange-600">
              {formatCurrency(customers?.totalSpending ?? 0)}
            </p>
          </div>
        </div>

        {/* Customer table */}

        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="border-b border-stone-100 p-5">
            <h3 className="font-bold text-stone-900">Customer details</h3>

            <p className="mt-1 text-xs text-stone-500">
              Customers registered in the selected period, up to 500 records.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-stone-50 text-xs text-stone-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Customer</th>
                  <th className="px-5 py-4 font-semibold">Contact</th>
                  <th className="px-5 py-4 font-semibold">Registered</th>
                  <th className="px-5 py-4 font-semibold">Orders</th>
                  <th className="px-5 py-4 font-semibold">Spending</th>
                  <th className="px-5 py-4 font-semibold">Account</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-100">
                {customers?.records.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-stone-800">
                        {item.name}
                      </p>

                      <p className="mt-1 text-xs text-stone-400">
                        {item.email}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-stone-500">
                      {item.phone || "—"}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-stone-500">
                      {formatDate(item.registeredAt)}
                    </td>

                    <td className="px-5 py-4 font-medium text-stone-700">
                      {item.orderCount}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-stone-800">
                      {formatCurrency(item.totalSpending)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <StatusBadge
                        status={item.isActive ? "ACTIVE" : "INACTIVE"}
                      />
                    </td>
                  </tr>
                ))}

                {!customers?.records.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-stone-400"
                    >
                      No customers found for this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Footer note */}

      <section className="rounded-2xl bg-stone-950 p-6 text-white sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-orange-400">
              BUILDMART BUSINESS INSIGHTS
            </p>

            <h3 className="mt-2 text-xl font-bold">
              Make better decisions with your business data.
            </h3>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-400">
              Review sales performance, monitor stock levels, understand
              purchasing activity and track customer engagement from one place.
            </p>
          </div>

          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-orange-600">
            <Activity size={27} />
          </div>
        </div>
      </section>
    </div>
  );
}
