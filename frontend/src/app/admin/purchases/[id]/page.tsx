"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Save,
  X,
  Edit3,
  RefreshCw,
  ClipboardList,
  Package,
  Truck,
  Clock,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  User,
  Phone,
  Mail,
  MapPin,
  FileText,
  IndianRupee,
  AlertCircle,
  Boxes,
  ShoppingBag,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type PurchaseStatus = "DRAFT" | "ORDERED" | "RECEIVED" | "CANCELLED";

type PurchaseProduct = {
  id: string;
  name: string;
  sku: string;
  brand: string | null;
  unit: string;
  costPrice: string | number;
  isActive: boolean;
};

type PurchaseItem = {
  id: string;
  productId: string;
  quantity: string | number;
  unitPrice: string | number;
  totalPrice: string | number;
  product: PurchaseProduct;
};

type Supplier = {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  address: string | null;
  gstNumber: string | null;
  isActive: boolean;
};

type Purchase = {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  supplier: Supplier;
  status: PurchaseStatus;
  totalAmount: string | number;
  notes: string | null;
  items: PurchaseItem[];
  createdAt: string;
  updatedAt: string;
};

type PurchaseDetailsResponse = {
  success: boolean;
  message?: string;
  purchase: Purchase;
};

type SupplierListResponse = {
  success: boolean;
  suppliers: Supplier[];
};

type ProductOption = {
  id: string;
  name: string;
  sku: string;
  brand: string | null;
  unit: string;
  isActive: boolean;
};

type ProductListResponse = {
  success: boolean;
  products: ProductOption[];
};

type EditItem = {
  rowId: string;
  productId: string;
  quantity: string;
  unitPrice: string;
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const quantityFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 3,
});

const formatCurrency = (amount: string | number) =>
  currencyFormatter.format(Number(amount) || 0);

const formatDate = (date: string) => dateFormatter.format(new Date(date));

const formatDateTime = (date: string) =>
  dateTimeFormatter.format(new Date(date));

const formatUnit = (unit: string) => unit.replaceAll("_", " ");

const getStatusStyle = (status: PurchaseStatus) => {
  switch (status) {
    case "DRAFT":
      return "bg-stone-100 text-stone-700";
    case "ORDERED":
      return "bg-blue-100 text-blue-700";
    case "RECEIVED":
      return "bg-green-100 text-green-700";
    case "CANCELLED":
      return "bg-red-100 text-red-700";
  }
};

const getStatusIcon = (status: PurchaseStatus) => {
  switch (status) {
    case "DRAFT":
      return <Clock size={15} />;
    case "ORDERED":
      return <Truck size={15} />;
    case "RECEIVED":
      return <CheckCircle2 size={15} />;
    case "CANCELLED":
      return <XCircle size={15} />;
  }
};

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export default function AdminPurchaseDetailsPage() {
  const params = useParams<{ id: string }>();
  const purchaseId = params.id;

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [supplierId, setSupplierId] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<EditItem[]>([]);
  const [itemsChanged, setItemsChanged] = useState(false);

  const saveInProgressRef = useRef(false);
  const actionInProgressRef = useRef(false);
  const editOptionsControllerRef = useRef<AbortController | null>(null);
  const editOptionsRequestRef = useRef(0);

  const loadPurchase = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setLoading(true);
        setError("");

        const response = await apiRequest<PurchaseDetailsResponse>(
          `/admin/purchases/${purchaseId}`,
          { signal },
        );

        if (signal?.aborted) return;

        setPurchase(response.purchase);
      } catch (err) {
        if (signal?.aborted) return;

        setError(getErrorMessage(err, "Unable to load purchase details."));
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [purchaseId],
  );

  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadPurchase(controller.signal);
      }
    });

    return () => controller.abort();
  }, [loadPurchase]);

  useEffect(() => {
    return () => {
      editOptionsControllerRef.current?.abort();
    };
  }, []);

  const loadEditOptions = useCallback(async () => {
    editOptionsControllerRef.current?.abort();

    const controller = new AbortController();
    editOptionsControllerRef.current = controller;

    const requestId = ++editOptionsRequestRef.current;

    try {
      setLoadingOptions(true);
      setActionError("");

      const [supplierResponse, productResponse] = await Promise.all([
        apiRequest<SupplierListResponse>(
          "/admin/suppliers?status=ACTIVE&page=1&limit=50",
          { signal: controller.signal },
        ),
        apiRequest<ProductListResponse>(
          "/admin/products?status=ACTIVE&page=1&limit=50",
          { signal: controller.signal },
        ),
      ]);

      if (
        controller.signal.aborted ||
        requestId !== editOptionsRequestRef.current
      ) {
        return false;
      }

      setSuppliers(supplierResponse.suppliers);
      setProducts(productResponse.products);

      return true;
    } catch (err) {
      if (controller.signal.aborted) return false;

      setActionError(
        getErrorMessage(err, "Unable to load suppliers and products."),
      );

      return false;
    } finally {
      if (requestId === editOptionsRequestRef.current) {
        setLoadingOptions(false);
      }
    }
  }, []);

  const availableProducts = useMemo(() => {
    const productMap = new Map<string, ProductOption>();

    products.forEach((product) => {
      productMap.set(product.id, product);
    });

    purchase?.items.forEach((item) => {
      if (!productMap.has(item.productId)) {
        productMap.set(item.productId, {
          id: item.product.id,
          name: item.product.name,
          sku: item.product.sku,
          brand: item.product.brand,
          unit: item.product.unit,
          isActive: item.product.isActive,
        });
      }
    });

    return Array.from(productMap.values());
  }, [products, purchase]);

  const selectedSupplier = useMemo(
    () => suppliers.find((supplier) => supplier.id === supplierId),
    [suppliers, supplierId],
  );

  const beginEditing = async () => {
    if (!purchase || purchase.status !== "DRAFT" || loadingOptions) return;

    const loaded = await loadEditOptions();

    if (!loaded) return;

    setSupplierId(purchase.supplierId);
    setNotes(purchase.notes ?? "");
    setItems(
      purchase.items.map((item) => ({
        rowId: item.id,
        productId: item.productId,
        quantity: String(item.quantity),
        unitPrice: String(item.unitPrice),
      })),
    );
    setItemsChanged(false);
    setEditing(true);
    setActionError("");
    setSuccessMessage("");
  };

  const cancelEditing = () => {
    if (!purchase || saving) return;

    editOptionsControllerRef.current?.abort();

    setEditing(false);
    setSupplierId(purchase.supplierId);
    setNotes(purchase.notes ?? "");
    setItemsChanged(false);
    setActionError("");
  };

  const addItem = () => {
    setItems((current) => [
      ...current,
      {
        rowId: crypto.randomUUID(),
        productId: "",
        quantity: "1",
        unitPrice: "",
      },
    ]);

    setItemsChanged(true);
  };

  const updateItem = (
    rowId: string,
    field: keyof Omit<EditItem, "rowId">,
    value: string,
  ) => {
    setItems((current) =>
      current.map((item) =>
        item.rowId === rowId ? { ...item, [field]: value } : item,
      ),
    );

    setItemsChanged(true);
  };

  const removeItem = (rowId: string) => {
    setItems((current) => current.filter((item) => item.rowId !== rowId));
    setItemsChanged(true);
  };

  const getLineTotal = (item: EditItem) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);

    if (
      !Number.isFinite(quantity) ||
      !Number.isFinite(unitPrice) ||
      quantity <= 0 ||
      unitPrice < 0
    ) {
      return 0;
    }

    return Math.round(quantity * unitPrice * 100) / 100;
  };

  const editedTotal = useMemo(
    () => items.reduce((sum, item) => sum + getLineTotal(item), 0),
    [items],
  );

  const savePurchase = async () => {
    if (!purchase || saveInProgressRef.current || actionInProgressRef.current) {
      return;
    }

    setActionError("");
    setSuccessMessage("");

    if (!supplierId) {
      setActionError("Please select a supplier.");
      return;
    }

    if (items.length === 0) {
      setActionError("A purchase must contain at least one product.");
      return;
    }

    const productIds = items.map((item) => item.productId);

    if (productIds.some((id) => !id)) {
      setActionError("Please select a product for every purchase item.");
      return;
    }

    if (new Set(productIds).size !== productIds.length) {
      setActionError("Duplicate products are not allowed.");
      return;
    }

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);

      if (
        !item.quantity.trim() ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !/^\d+(\.\d{1,3})?$/.test(item.quantity)
      ) {
        setActionError(
          `Item ${index + 1}: quantity must be greater than zero and have at most 3 decimal places.`,
        );
        return;
      }

      if (
        !item.unitPrice.trim() ||
        !Number.isFinite(unitPrice) ||
        unitPrice < 0 ||
        !/^\d+(\.\d{1,2})?$/.test(item.unitPrice)
      ) {
        setActionError(
          `Item ${index + 1}: unit price cannot be negative and must have at most 2 decimal places.`,
        );
        return;
      }
    }

    if (notes.length > 1000) {
      setActionError("Notes cannot exceed 1000 characters.");
      return;
    }

    const payload: {
      supplierId?: string;
      notes?: string;
      items?: {
        productId: string;
        quantity: number;
        unitPrice: number;
      }[];
    } = {};

    if (supplierId !== purchase.supplierId) {
      if (!selectedSupplier?.isActive) {
        setActionError("Please select an active supplier.");
        return;
      }

      payload.supplierId = supplierId;
    }

    if (notes.trim() !== (purchase.notes ?? "")) {
      payload.notes = notes.trim();
    }

    if (itemsChanged) {
      const inactiveSelectedProduct = items.find((item) => {
        const product = availableProducts.find(
          (option) => option.id === item.productId,
        );

        return product && !product.isActive;
      });

      if (inactiveSelectedProduct) {
        setActionError(
          "One or more selected products are inactive. Replace or remove them before saving item changes.",
        );
        return;
      }

      payload.items = items.map((item) => ({
        productId: item.productId,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      }));
    }

    if (Object.keys(payload).length === 0) {
      setActionError("No changes have been made.");
      return;
    }

    saveInProgressRef.current = true;

    try {
      setSaving(true);

      const response = await apiRequest<PurchaseDetailsResponse>(
        `/admin/purchases/${purchase.id}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );

      setPurchase(response.purchase);
      setEditing(false);
      setItemsChanged(false);
      setSuccessMessage(response.message || "Purchase updated successfully.");
    } catch (err) {
      setActionError(getErrorMessage(err, "Unable to update purchase."));
    } finally {
      saveInProgressRef.current = false;
      setSaving(false);
    }
  };

  const updateStatus = async (nextStatus: "ORDERED" | "CANCELLED") => {
    if (!purchase || actionInProgressRef.current || saveInProgressRef.current) {
      return;
    }

    const message =
      nextStatus === "ORDERED"
        ? "Mark this purchase as ordered? You will no longer be able to edit it."
        : "Cancel this purchase? This action cannot be undone.";

    if (!window.confirm(message)) return;

    actionInProgressRef.current = true;

    try {
      setActionLoading(true);
      setActionError("");
      setSuccessMessage("");

      const response = await apiRequest<PurchaseDetailsResponse>(
        `/admin/purchases/${purchase.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        },
      );

      setPurchase(response.purchase);
      setSuccessMessage(
        nextStatus === "ORDERED"
          ? "Purchase marked as ordered successfully."
          : "Purchase cancelled successfully.",
      );
    } catch (err) {
      setActionError(getErrorMessage(err, "Unable to update purchase status."));
    } finally {
      actionInProgressRef.current = false;
      setActionLoading(false);
    }
  };

  const receivePurchase = async () => {
    if (!purchase || actionInProgressRef.current || saveInProgressRef.current) {
      return;
    }

    const confirmed = window.confirm(
      `Receive purchase ${purchase.purchaseNumber}?\n\nThis will add the listed quantities to inventory and create stock movement records. This action cannot be undone.`,
    );

    if (!confirmed) return;

    actionInProgressRef.current = true;

    try {
      setActionLoading(true);
      setActionError("");
      setSuccessMessage("");

      const response = await apiRequest<PurchaseDetailsResponse>(
        `/admin/purchases/${purchase.id}/receive`,
        { method: "PATCH" },
      );

      setPurchase(response.purchase);
      setSuccessMessage(
        response.message ||
          "Purchase received and inventory updated successfully.",
      );
    } catch (err) {
      setActionError(getErrorMessage(err, "Unable to receive purchase."));
    } finally {
      actionInProgressRef.current = false;
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center">
        <RefreshCw size={30} className="animate-spin text-orange-600" />
        <p className="mt-3 text-sm text-stone-500">
          Loading purchase details...
        </p>
      </div>
    );
  }

  if (error || !purchase) {
    return (
      <div className="space-y-5">
        <Link
          href="/admin/purchases"
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 hover:text-orange-700"
        >
          <ArrowLeft size={17} />
          Back to Purchases
        </Link>

        <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
          <div className="flex items-center gap-2 font-semibold text-red-700">
            <AlertCircle size={19} />
            Unable to load purchase
          </div>
          <p className="mt-2 text-sm text-red-600">
            {error || "Purchase not found."}
          </p>
          <button
            type="button"
            onClick={() => void loadPurchase()}
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const isBusy = saving || actionLoading;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/admin/purchases"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-stone-500 transition hover:text-orange-700"
          >
            <ArrowLeft size={16} />
            Back to Purchases
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold text-stone-900">
              Purchase Details
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusStyle(purchase.status)}`}
            >
              {getStatusIcon(purchase.status)}
              {purchase.status}
            </span>
          </div>

          <p className="mt-1 text-sm text-stone-500">
            {purchase.purchaseNumber}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPurchase()}
          disabled={isBusy || loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
        >
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          {successMessage}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-stone-500">
                Purchase Total
              </p>
              <p className="mt-2 text-xl font-bold text-stone-900">
                {formatCurrency(purchase.totalAmount)}
              </p>
            </div>
            <div className="rounded-xl bg-orange-100 p-3 text-orange-700">
              <IndianRupee size={22} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-stone-500">
                Total Products
              </p>
              <p className="mt-2 text-xl font-bold text-stone-900">
                {purchase.items.length}
              </p>
            </div>
            <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
              <Package size={22} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-stone-500">Created On</p>
              <p className="mt-2 text-lg font-bold text-stone-900">
                {formatDate(purchase.createdAt)}
              </p>
            </div>
            <div className="rounded-xl bg-purple-100 p-3 text-purple-700">
              <ClipboardList size={22} />
            </div>
          </div>
        </div>
      </div>

      {!editing && (
        <div className="flex flex-wrap gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          {purchase.status === "DRAFT" && (
            <>
              <button
                type="button"
                onClick={() => void beginEditing()}
                disabled={isBusy || loadingOptions}
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
              >
                <Edit3 size={17} />
                {loadingOptions ? "Loading..." : "Edit Purchase"}
              </button>

              <button
                type="button"
                onClick={() => void updateStatus("ORDERED")}
                disabled={isBusy}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                <Truck size={17} />
                Mark as Ordered
              </button>

              <button
                type="button"
                onClick={() => void updateStatus("CANCELLED")}
                disabled={isBusy}
                className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
              >
                <XCircle size={17} />
                Cancel Purchase
              </button>
            </>
          )}

          {purchase.status === "ORDERED" && (
            <>
              <button
                type="button"
                onClick={() => void receivePurchase()}
                disabled={isBusy}
                className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-green-700 disabled:opacity-50"
              >
                <CheckCircle2 size={17} />
                Receive Purchase
              </button>

              <button
                type="button"
                onClick={() => void updateStatus("CANCELLED")}
                disabled={isBusy}
                className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
              >
                <XCircle size={17} />
                Cancel Purchase
              </button>
            </>
          )}

          {isBusy && (
            <span className="inline-flex items-center gap-2 text-sm text-stone-500">
              <RefreshCw size={15} className="animate-spin" />
              Processing...
            </span>
          )}

          {purchase.status === "RECEIVED" && (
            <p className="flex items-center gap-2 text-sm font-medium text-green-700">
              <CheckCircle2 size={18} />
              This purchase has been received and inventory has been updated.
            </p>
          )}

          {purchase.status === "CANCELLED" && (
            <p className="flex items-center gap-2 text-sm font-medium text-red-700">
              <XCircle size={18} />
              This purchase has been cancelled.
            </p>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-2">
          <div className="rounded-lg bg-orange-100 p-2 text-orange-700">
            <Truck size={19} />
          </div>
          <div>
            <h3 className="font-semibold text-stone-900">
              Supplier Information
            </h3>
            <p className="text-xs text-stone-500">
              Supplier associated with this purchase
            </p>
          </div>
        </div>

        {editing ? (
          <div>
            <label
              htmlFor="supplier"
              className="mb-2 block text-sm font-medium text-stone-700"
            >
              Select Supplier
            </label>

            <select
              id="supplier"
              value={supplierId}
              onChange={(event) => setSupplierId(event.target.value)}
              disabled={saving}
              className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            >
              <option value="" disabled>
                Select a supplier
              </option>

              {!suppliers.some(
                (supplier) => supplier.id === purchase.supplierId,
              ) && (
                <option value={purchase.supplierId} disabled>
                  {purchase.supplier.name} (Inactive)
                </option>
              )}

              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name} — {supplier.phone}
                </option>
              ))}
            </select>

            {purchase.supplierId !== supplierId && (
              <p className="mt-2 text-xs text-orange-700">
                Supplier will be changed when you save.
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-start gap-3">
              <User size={18} className="mt-0.5 text-stone-400" />
              <div>
                <p className="text-xs text-stone-500">Supplier Name</p>
                <p className="mt-1 font-semibold text-stone-900">
                  {purchase.supplier.name}
                </p>
                {!purchase.supplier.isActive && (
                  <span className="mt-1 inline-block rounded-md bg-red-100 px-2 py-1 text-xs text-red-700">
                    Inactive supplier
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Phone size={18} className="mt-0.5 text-stone-400" />
              <div>
                <p className="text-xs text-stone-500">Phone</p>
                <p className="mt-1 font-medium text-stone-800">
                  {purchase.supplier.phone}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Mail size={18} className="mt-0.5 text-stone-400" />
              <div>
                <p className="text-xs text-stone-500">Email</p>
                <p className="mt-1 break-all font-medium text-stone-800">
                  {purchase.supplier.email || "Not provided"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin size={18} className="mt-0.5 text-stone-400" />
              <div>
                <p className="text-xs text-stone-500">Address</p>
                <p className="mt-1 text-sm text-stone-800">
                  {purchase.supplier.address || "Not provided"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <FileText size={18} className="mt-0.5 text-stone-400" />
              <div>
                <p className="text-xs text-stone-500">GST Number</p>
                <p className="mt-1 font-medium text-stone-800">
                  {purchase.supplier.gstNumber || "Not provided"}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-blue-100 p-2 text-blue-700">
              <Boxes size={19} />
            </div>
            <div>
              <h3 className="font-semibold text-stone-900">Purchase Items</h3>
              <p className="text-xs text-stone-500">
                {purchase.items.length} product
                {purchase.items.length === 1 ? "" : "s"} in this purchase
              </p>
            </div>
          </div>

          {editing && (
            <button
              type="button"
              onClick={addItem}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
            >
              <Plus size={16} />
              Add Product
            </button>
          )}
        </div>

        {editing ? (
          <div className="space-y-4 p-5">
            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 py-10 text-center">
                <ShoppingBag size={30} className="mx-auto text-stone-300" />
                <p className="mt-3 text-sm text-stone-500">
                  No products added yet.
                </p>
                <button
                  type="button"
                  onClick={addItem}
                  className="mt-3 text-sm font-semibold text-orange-600 hover:text-orange-700"
                >
                  Add your first product
                </button>
              </div>
            ) : (
              items.map((item, index) => {
                const selectedProduct = availableProducts.find(
                  (product) => product.id === item.productId,
                );

                return (
                  <div
                    key={item.rowId}
                    className="rounded-xl border border-stone-200 p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-sm font-semibold text-stone-800">
                        Item {index + 1}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeItem(item.rowId)}
                        disabled={saving}
                        aria-label={`Remove item ${index + 1}`}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 size={15} />
                        Remove
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                      <div className="md:col-span-2">
                        <label
                          htmlFor={`product-${item.rowId}`}
                          className="mb-1.5 block text-xs font-medium text-stone-600"
                        >
                          Product
                        </label>
                        <select
                          id={`product-${item.rowId}`}
                          value={item.productId}
                          disabled={saving}
                          onChange={(event) =>
                            updateItem(
                              item.rowId,
                              "productId",
                              event.target.value,
                            )
                          }
                          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:opacity-50"
                        >
                          <option value="">Select product</option>
                          {availableProducts.map((product) => (
                            <option
                              key={product.id}
                              value={product.id}
                              disabled={!product.isActive}
                            >
                              {product.name} ({product.sku})
                              {!product.isActive ? " — Inactive" : ""}
                            </option>
                          ))}
                        </select>

                        {selectedProduct && (
                          <p className="mt-1 text-xs text-stone-500">
                            Unit: {formatUnit(selectedProduct.unit)}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`quantity-${item.rowId}`}
                          className="mb-1.5 block text-xs font-medium text-stone-600"
                        >
                          Quantity
                        </label>
                        <input
                          id={`quantity-${item.rowId}`}
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={item.quantity}
                          disabled={saving}
                          onChange={(event) =>
                            updateItem(
                              item.rowId,
                              "quantity",
                              event.target.value,
                            )
                          }
                          className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:opacity-50"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`unit-price-${item.rowId}`}
                          className="mb-1.5 block text-xs font-medium text-stone-600"
                        >
                          Unit Price (₹)
                        </label>
                        <input
                          id={`unit-price-${item.rowId}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitPrice}
                          disabled={saving}
                          onChange={(event) =>
                            updateItem(
                              item.rowId,
                              "unitPrice",
                              event.target.value,
                            )
                          }
                          className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:opacity-50"
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex justify-end border-t border-stone-100 pt-3">
                      <p className="text-sm text-stone-600">
                        Line Total:{" "}
                        <span className="font-bold text-stone-900">
                          {formatCurrency(getLineTotal(item))}
                        </span>
                      </p>
                    </div>
                  </div>
                );
              })
            )}

            {products.length === 50 && (
              <p className="text-xs text-amber-700">
                The product selector currently loads the first 50 active
                products. Products beyond this limit are not shown.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left">
              <thead className="bg-stone-50 text-xs uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Product</th>
                  <th className="px-5 py-4 font-semibold">SKU</th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Quantity
                  </th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Unit Price
                  </th>
                  <th className="px-5 py-4 text-right font-semibold">Total</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-100">
                {purchase.items.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50">
                    <td className="px-5 py-4">
                      <p className="font-medium text-stone-900">
                        {item.product.name}
                      </p>
                      {item.product.brand && (
                        <p className="mt-1 text-xs text-stone-500">
                          {item.product.brand}
                        </p>
                      )}
                      {!item.product.isActive && (
                        <span className="mt-1 inline-block rounded bg-red-100 px-2 py-0.5 text-xs text-red-700">
                          Inactive product
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-sm text-stone-600">
                      {item.product.sku}
                    </td>

                    <td className="px-5 py-4 text-right text-sm text-stone-700">
                      {quantityFormatter.format(Number(item.quantity))}{" "}
                      <span className="text-xs text-stone-500">
                        {formatUnit(item.product.unit)}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-right text-sm text-stone-700">
                      {formatCurrency(item.unitPrice)}
                    </td>

                    <td className="px-5 py-4 text-right font-semibold text-stone-900">
                      {formatCurrency(item.totalPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-stone-200 bg-stone-50 px-5 py-5">
          <div className="ml-auto max-w-sm space-y-2">
            <div className="flex items-center justify-between text-sm text-stone-600">
              <span>Products</span>
              <span>{editing ? items.length : purchase.items.length}</span>
            </div>
            <div className="flex items-center justify-between border-t border-stone-200 pt-3">
              <span className="font-semibold text-stone-900">Grand Total</span>
              <span className="text-xl font-bold text-orange-700">
                {formatCurrency(editing ? editedTotal : purchase.totalAmount)}
              </span>
            </div>
            {editing && (
              <p className="text-right text-xs text-stone-500">
                Calculated from the edited item quantities and prices.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <div className="rounded-lg bg-purple-100 p-2 text-purple-700">
            <FileText size={19} />
          </div>
          <div>
            <h3 className="font-semibold text-stone-900">Purchase Notes</h3>
            <p className="text-xs text-stone-500">
              Additional information about this purchase
            </p>
          </div>
        </div>

        {editing ? (
          <div>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={saving}
              maxLength={1000}
              rows={4}
              placeholder="Enter purchase notes (optional)..."
              className="w-full resize-y rounded-xl border border-stone-300 px-4 py-3 text-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:opacity-50"
            />
            <p className="mt-1 text-right text-xs text-stone-400">
              {notes.length}/1000 characters
            </p>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-6 text-stone-700">
            {purchase.notes || "No notes added for this purchase."}
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 font-semibold text-stone-900">
          Record Information
        </h3>

        <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-stone-500">Purchase Number</p>
            <p className="mt-1 font-medium text-stone-800">
              {purchase.purchaseNumber}
            </p>
          </div>

          <div>
            <p className="text-xs text-stone-500">Current Status</p>
            <p className="mt-1 font-medium text-stone-800">{purchase.status}</p>
          </div>

          <div>
            <p className="text-xs text-stone-500">Created</p>
            <p className="mt-1 font-medium text-stone-800">
              {formatDateTime(purchase.createdAt)}
            </p>
          </div>

          <div>
            <p className="text-xs text-stone-500">Last Updated</p>
            <p className="mt-1 font-medium text-stone-800">
              {formatDateTime(purchase.updatedAt)}
            </p>
          </div>
        </div>
      </div>

      {editing && (
        <div className="sticky bottom-4 z-10 flex flex-col justify-end gap-3 rounded-2xl border border-stone-200 bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row">
          <button
            type="button"
            onClick={cancelEditing}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            <X size={17} />
            Cancel
          </button>

          <button
            type="button"
            onClick={() => void savePurchase()}
            disabled={saving || loadingOptions}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      )}
    </div>
  );
}
