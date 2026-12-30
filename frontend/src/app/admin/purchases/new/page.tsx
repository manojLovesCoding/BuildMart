"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Trash2,
  RefreshCw,
  ClipboardList,
  Truck,
  Package,
  IndianRupee,
  AlertCircle,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type Supplier = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  isActive: boolean;
};

type SuppliersResponse = {
  success: boolean;
  suppliers: Supplier[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type Product = {
  id: string;
  name: string;
  sku: string;
  brand: string | null;
  pricingType: "FIXED" | "AREA";
  unit: string;
  price: string | number;
  isActive: boolean;
  category: {
    id: string;
    name: string;
    slug: string;
  } | null;
};

type ProductsResponse = {
  success: boolean;
  message: string;
  products: Product[];
  pagination: {
    currentPage: number;
    limit: number;
    totalProducts: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};

type PurchaseItemForm = {
  localId: string;
  productId: string;
  quantity: string;
  unitPrice: string;
};

type PurchaseCreateResponse = {
  success: boolean;
  message: string;
  purchase: {
    id: string;
    purchaseNumber: string;
  };
};

const MAX_ITEMS = 100;
const MAX_QUANTITY = 999999999;
const MAX_UNIT_PRICE = 9999999999.99;

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatCurrency = (value: number) => currencyFormatter.format(value);

const formatUnit = (unit: string) => unit.replaceAll("_", " ");

const roundMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const getItemTotal = (item: PurchaseItemForm): number => {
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

  return roundMoney(quantity * unitPrice);
};

export default function AdminNewPurchasePage() {
  const router = useRouter();
  const itemIdPrefix = useId();

  const nextItemIdRef = useRef(0);
  const submittingRef = useRef(false);

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [notes, setNotes] = useState("");

  const [items, setItems] = useState<PurchaseItemForm[]>(() => [
    {
      localId: itemIdPrefix,
      productId: "",
      quantity: "1",
      unitPrice: "",
    },
  ]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [supplierError, setSupplierError] = useState("");
  const [productError, setProductError] = useState("");

  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );

  const selectedSupplier = useMemo(
    () => suppliers.find((supplier) => supplier.id === supplierId),
    [suppliers, supplierId],
  );

  const subtotal = useMemo(
    () =>
      roundMoney(items.reduce((total, item) => total + getItemTotal(item), 0)),
    [items],
  );

  const loadData = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError("");
    setSupplierError("");
    setProductError("");

    const [supplierResult, productResult] = await Promise.allSettled([
      apiRequest<SuppliersResponse>(
        "/admin/suppliers?status=ACTIVE&page=1&limit=50&sort=NAME_ASC",
        { signal },
      ),
      apiRequest<ProductsResponse>(
        "/admin/products?status=ACTIVE&page=1&limit=50",
        { signal },
      ),
    ]);

    if (signal.aborted) return;

    if (supplierResult.status === "fulfilled") {
      const activeSuppliers = supplierResult.value.suppliers.filter(
        (supplier) => supplier.isActive,
      );

      setSuppliers(activeSuppliers);
    } else {
      setSupplierError(
        supplierResult.reason instanceof Error
          ? supplierResult.reason.message
          : "Unable to load suppliers.",
      );
    }

    if (productResult.status === "fulfilled") {
      const activeProducts = productResult.value.products.filter(
        (product) => product.isActive,
      );

      setProducts(activeProducts);
    } else {
      setProductError(
        productResult.reason instanceof Error
          ? productResult.reason.message
          : "Unable to load products.",
      );
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadData(controller.signal);
      }
    });

    return () => controller.abort();
  }, [loadData]);

  const updateItem = (
    localId: string,
    field: keyof Omit<PurchaseItemForm, "localId">,
    value: string,
  ) => {
    setItems((current) =>
      current.map((item) =>
        item.localId === localId ? { ...item, [field]: value } : item,
      ),
    );
  };

  const handleProductChange = (localId: string, productId: string) => {
    updateItem(localId, "productId", productId);
  };

  const addItem = () => {
    setItems((current) => {
      if (current.length >= MAX_ITEMS) return current;

      nextItemIdRef.current += 1;

      return [
        ...current,
        {
          localId: `${itemIdPrefix}-${nextItemIdRef.current}`,
          productId: "",
          quantity: "1",
          unitPrice: "",
        },
      ];
    });
  };

  const removeItem = (localId: string) => {
    setItems((current) => {
      if (current.length <= 1) return current;

      return current.filter((item) => item.localId !== localId);
    });
  };

  const validateForm = (): boolean => {
    setError("");

    if (!supplierId) {
      setError("Please select a supplier.");
      return false;
    }

    if (!selectedSupplier || !selectedSupplier.isActive) {
      setError("Please select an active supplier.");
      return false;
    }

    if (items.length === 0) {
      setError("Add at least one product to the purchase.");
      return false;
    }

    if (items.length > MAX_ITEMS) {
      setError(`A purchase cannot contain more than ${MAX_ITEMS} items.`);
      return false;
    }

    if (notes.trim().length > 1000) {
      setError("Purchase notes cannot exceed 1000 characters.");
      return false;
    }

    const seenProducts = new Set<string>();

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const itemNumber = index + 1;

      if (!item.productId) {
        setError(`Please select a product for item ${itemNumber}.`);
        return false;
      }

      if (seenProducts.has(item.productId)) {
        setError("The same product cannot be added more than once.");
        return false;
      }

      seenProducts.add(item.productId);

      const product = productById.get(item.productId);

      if (!product || !product.isActive) {
        setError(`Item ${itemNumber} contains an unavailable product.`);
        return false;
      }

      if (!item.quantity.trim()) {
        setError(`Enter a quantity for item ${itemNumber}.`);
        return false;
      }

      const quantity = Number(item.quantity);

      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > MAX_QUANTITY
      ) {
        setError(
          `Quantity for item ${itemNumber} must be greater than zero and within the allowed range.`,
        );
        return false;
      }

      if (!/^\d+(\.\d{1,3})?$/.test(item.quantity.trim())) {
        setError(
          `Quantity for item ${itemNumber} can have a maximum of 3 decimal places.`,
        );
        return false;
      }

      if (!item.unitPrice.trim()) {
        setError(`Enter a unit purchase price for item ${itemNumber}.`);
        return false;
      }

      const unitPrice = Number(item.unitPrice);

      if (
        !Number.isFinite(unitPrice) ||
        unitPrice < 0 ||
        unitPrice > MAX_UNIT_PRICE
      ) {
        setError(
          `Unit price for item ${itemNumber} must be a valid non-negative amount.`,
        );
        return false;
      }

      if (!/^\d+(\.\d{1,2})?$/.test(item.unitPrice.trim())) {
        setError(
          `Unit price for item ${itemNumber} can have a maximum of 2 decimal places.`,
        );
        return false;
      }

      const lineTotal = quantity * unitPrice;

      if (!Number.isFinite(lineTotal) || lineTotal > MAX_UNIT_PRICE) {
        setError(`The total for item ${itemNumber} is too large.`);
        return false;
      }
    }

    if (subtotal <= 0) {
      setError("The purchase total must be greater than zero.");
      return false;
    }

    return true;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submittingRef.current || loading) return;
    if (!validateForm()) return;

    const payload = {
      supplierId,
      notes: notes.trim() || undefined,
      items: items.map((item) => ({
        productId: item.productId,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      })),
    };

    submittingRef.current = true;
    setSaving(true);
    setError("");

    try {
      const response = await apiRequest<PurchaseCreateResponse>(
        "/admin/purchases",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );

      if (!response.purchase?.id) {
        throw new Error(
          response.message ||
            "Purchase was created, but its ID was not returned.",
        );
      }

      router.push("/admin/purchases");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create purchase.",
      );
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/admin/purchases"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-stone-500 transition hover:text-orange-600"
          >
            <ArrowLeft size={16} />
            Back to Purchases
          </Link>

          <h2 className="text-2xl font-bold text-stone-900">Create Purchase</h2>

          <p className="mt-1 text-sm text-stone-500">
            Record a new supplier purchase. It will be saved as a draft.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-orange-700">
          <ClipboardList size={18} />
          Draft Purchase
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border border-stone-200 bg-white p-8">
          <div className="flex items-center justify-center gap-3 text-sm text-stone-500">
            <RefreshCw size={18} className="animate-spin" />
            Loading suppliers and products...
          </div>
        </div>
      )}

      {!loading && (supplierError || productError) && (
        <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {supplierError && <p>Supplier loading error: {supplierError}</p>}
          {productError && <p>Product loading error: {productError}</p>}
          <p className="text-xs">
            Refresh the page after resolving the API issue.
          </p>
        </div>
      )}

      {!loading && suppliers.length === 0 && !supplierError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No active suppliers are available. Activate or create a supplier
          before creating a purchase.
          <Link
            href="/admin/suppliers"
            className="ml-1 font-semibold underline"
          >
            Manage suppliers
          </Link>
        </div>
      )}

      {!loading && products.length === 0 && !productError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No active products are available. Add or activate products before
          creating a purchase.
          <Link href="/admin/products" className="ml-1 font-semibold underline">
            Manage products
          </Link>
        </div>
      )}

      {!loading && !supplierError && !productError && (
        <form onSubmit={handleSubmit} className="space-y-6" aria-busy={saving}>
          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                <Truck size={21} />
              </div>
              <div>
                <h3 className="font-semibold text-stone-900">
                  Supplier Information
                </h3>
                <p className="mt-0.5 text-xs text-stone-500">
                  Choose the supplier for this purchase.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <label
                  htmlFor="purchase-supplier"
                  className="mb-1.5 block text-sm font-semibold text-stone-700"
                >
                  Supplier <span className="text-red-500">*</span>
                </label>

                <select
                  id="purchase-supplier"
                  required
                  value={supplierId}
                  onChange={(event) => setSupplierId(event.target.value)}
                  disabled={saving || suppliers.length === 0}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-sm text-stone-800 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-stone-100"
                >
                  <option value="">Select a supplier</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name} — {supplier.phone}
                    </option>
                  ))}
                </select>
              </div>

              {selectedSupplier && (
                <div className="flex items-center rounded-xl bg-stone-50 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-stone-800">
                      {selectedSupplier.name}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      {selectedSupplier.phone}
                      {selectedSupplier.email
                        ? ` • ${selectedSupplier.email}`
                        : ""}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
            <div className="flex flex-col justify-between gap-3 border-b border-stone-200 p-5 sm:flex-row sm:items-center sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                  <Package size={21} />
                </div>
                <div>
                  <h3 className="font-semibold text-stone-900">
                    Purchase Items
                  </h3>
                  <p className="mt-0.5 text-xs text-stone-500">
                    Add products and enter supplier purchase prices.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={addItem}
                disabled={saving || items.length >= MAX_ITEMS}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus size={17} />
                Add Product
              </button>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              {items.map((item, index) => {
                const selectedProduct = productById.get(item.productId);
                const lineTotal = getItemTotal(item);

                const usedProductIds = new Set(
                  items
                    .filter(
                      (otherItem) =>
                        otherItem.localId !== item.localId &&
                        otherItem.productId !== "",
                    )
                    .map((otherItem) => otherItem.productId),
                );

                return (
                  <div
                    key={item.localId}
                    className="rounded-xl border border-stone-200 p-4 sm:p-5"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-50 text-xs font-bold text-orange-700">
                          {index + 1}
                        </span>
                        <h4 className="text-sm font-semibold text-stone-800">
                          Purchase Item
                        </h4>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item.localId)}
                        disabled={saving || items.length <= 1}
                        title="Remove item"
                        aria-label={`Remove purchase item ${index + 1}`}
                        className="rounded-lg border border-stone-200 p-2 text-stone-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className="lg:col-span-2">
                        <label
                          htmlFor={`purchase-product-${item.localId}`}
                          className="mb-1.5 block text-sm font-semibold text-stone-700"
                        >
                          Product <span className="text-red-500">*</span>
                        </label>

                        <select
                          id={`purchase-product-${item.localId}`}
                          required
                          value={item.productId}
                          onChange={(event) =>
                            handleProductChange(
                              item.localId,
                              event.target.value,
                            )
                          }
                          disabled={saving || products.length === 0}
                          className="w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-sm text-stone-800 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-stone-100"
                        >
                          <option value="">Select a product</option>
                          {products.map((product) => (
                            <option
                              key={product.id}
                              value={product.id}
                              disabled={usedProductIds.has(product.id)}
                            >
                              {product.name} — {product.sku}
                              {product.brand ? ` (${product.brand})` : ""}
                            </option>
                          ))}
                        </select>

                        {selectedProduct && (
                          <p className="mt-2 text-xs text-stone-500">
                            {selectedProduct.category?.name || "Uncategorized"}{" "}
                            • {formatUnit(selectedProduct.unit)}
                            {selectedProduct.pricingType === "AREA"
                              ? " • Area-based product"
                              : " • Fixed-price product"}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`purchase-quantity-${item.localId}`}
                          className="mb-1.5 block text-sm font-semibold text-stone-700"
                        >
                          Quantity <span className="text-red-500">*</span>
                        </label>

                        <input
                          id={`purchase-quantity-${item.localId}`}
                          type="number"
                          required
                          min="0.001"
                          max={MAX_QUANTITY}
                          step="0.001"
                          inputMode="decimal"
                          value={item.quantity}
                          onChange={(event) =>
                            updateItem(
                              item.localId,
                              "quantity",
                              event.target.value,
                            )
                          }
                          disabled={saving}
                          placeholder="Enter quantity"
                          className="w-full rounded-xl border border-stone-300 px-3 py-3 text-sm text-stone-800 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-stone-100"
                        />

                        {selectedProduct && (
                          <p className="mt-1 text-xs text-stone-400">
                            Unit: {formatUnit(selectedProduct.unit)}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`purchase-price-${item.localId}`}
                          className="mb-1.5 block text-sm font-semibold text-stone-700"
                        >
                          Unit Purchase Price (₹){" "}
                          <span className="text-red-500">*</span>
                        </label>

                        <div className="relative">
                          <IndianRupee
                            size={16}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                          />
                          <input
                            id={`purchase-price-${item.localId}`}
                            type="number"
                            required
                            min="0"
                            max={MAX_UNIT_PRICE}
                            step="0.01"
                            inputMode="decimal"
                            value={item.unitPrice}
                            onChange={(event) =>
                              updateItem(
                                item.localId,
                                "unitPrice",
                                event.target.value,
                              )
                            }
                            disabled={saving}
                            placeholder="Enter purchase price"
                            className="w-full rounded-xl border border-stone-300 py-3 pl-9 pr-3 text-sm text-stone-800 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-stone-100"
                          />
                        </div>
                        <p className="mt-1 text-xs text-stone-400">
                          Enter the actual supplier price per unit.
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between rounded-lg bg-stone-50 px-4 py-3">
                      <span className="text-sm font-medium text-stone-600">
                        Item Total
                      </span>
                      <span className="text-base font-bold text-stone-900">
                        {formatCurrency(lineTotal)}
                      </span>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={addItem}
                disabled={saving || items.length >= MAX_ITEMS}
                className="inline-flex items-center gap-2 text-sm font-semibold text-orange-600 transition hover:text-orange-700 disabled:opacity-50"
              >
                <Plus size={17} />
                Add another product
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <h3 className="font-semibold text-stone-900">
              Additional Information
            </h3>

            <div className="mt-4">
              <label
                htmlFor="purchase-notes"
                className="mb-1.5 block text-sm font-semibold text-stone-700"
              >
                Purchase Notes
              </label>

              <textarea
                id="purchase-notes"
                rows={4}
                maxLength={1000}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                disabled={saving}
                placeholder="Add invoice details, payment terms, delivery information or other notes..."
                className="w-full resize-y rounded-xl border border-stone-300 px-3 py-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-stone-100"
              />

              <p className="mt-1 text-right text-xs text-stone-400">
                {notes.length}/1000 characters
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-orange-200 bg-orange-50/50 p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-medium text-stone-600">
                  Purchase Grand Total
                </p>
                <p className="mt-1 text-3xl font-bold text-stone-900">
                  {formatCurrency(subtotal)}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {items.length} purchase{" "}
                  {items.length === 1 ? "item" : "items"}
                </p>
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Link
                  href="/admin/purchases"
                  className="inline-flex items-center justify-center rounded-xl border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
                >
                  Cancel
                </Link>

                <button
                  type="submit"
                  disabled={
                    saving ||
                    loading ||
                    suppliers.length === 0 ||
                    products.length === 0
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <RefreshCw size={17} className="animate-spin" />
                      Creating Purchase...
                    </>
                  ) : (
                    <>
                      <Plus size={17} />
                      Create Draft Purchase
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}
