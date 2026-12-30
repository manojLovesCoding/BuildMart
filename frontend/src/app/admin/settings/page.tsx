"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Store,
  Building2,
  MapPin,
  Receipt,
  Truck,
  SlidersHorizontal,
  RefreshCw,
  Save,
  CheckCircle2,
  AlertCircle,
  Settings,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type StoreSettings = {
  id: string;
  storeName: string;
  businessName: string | null;
  email: string | null;
  phone: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string;
  gstin: string | null;
  gstRate: string | number;
  deliveryCharge: string | number;
  allowHomeDelivery: boolean;
  allowStorePickup: boolean;
  isStoreOpen: boolean;
  currency: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
};

type SettingsResponse = {
  success: boolean;
  settings: StoreSettings;
};

type SettingsMutationResponse = {
  success: boolean;
  message: string;
  settings: StoreSettings;
};

type SettingsForm = {
  storeName: string;
  businessName: string;
  email: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  gstin: string;
  gstRate: string;
  deliveryCharge: string;
  allowHomeDelivery: boolean;
  allowStorePickup: boolean;
  isStoreOpen: boolean;
  currency: string;
  timezone: string;
};

const EMPTY_FORM: SettingsForm = {
  storeName: "BuildMart",
  businessName: "",
  email: "",
  phone: "",
  addressLine: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
  gstin: "",
  gstRate: "18",
  deliveryCharge: "100",
  allowHomeDelivery: true,
  allowStorePickup: true,
  isStoreOpen: true,
  currency: "INR",
  timezone: "Asia/Kolkata",
};

const inputClass =
  "w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100";

const labelClass = "mb-1.5 block text-sm font-semibold text-stone-700";

function settingsToForm(settings: StoreSettings): SettingsForm {
  return {
    storeName: settings.storeName,
    businessName: settings.businessName || "",
    email: settings.email || "",
    phone: settings.phone || "",
    addressLine: settings.addressLine || "",
    city: settings.city || "",
    state: settings.state || "",
    postalCode: settings.postalCode || "",
    country: settings.country,
    gstin: settings.gstin || "",
    gstRate: String(settings.gstRate),
    deliveryCharge: String(settings.deliveryCharge),
    allowHomeDelivery: settings.allowHomeDelivery,
    allowStorePickup: settings.allowStorePickup,
    isStoreOpen: settings.isStoreOpen,
    currency: settings.currency,
    timezone: settings.timezone,
  };
}

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function SectionHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Store;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
        <Icon size={20} />
      </div>
      <div>
        <h3 className="font-semibold text-stone-900">{title}</h3>
        <p className="mt-1 text-sm text-stone-500">{description}</p>
      </div>
    </div>
  );
}

function FormField({
  label,
  id,
  value,
  onChange,
  placeholder,
  type = "text",
  required = false,
  maxLength,
  hint,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {required ? " *" : ""}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      />
      {hint && <p className="mt-1 text-xs text-stone-400">{hint}</p>}
    </div>
  );
}

function ToggleField({
  title,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-start justify-between gap-4 rounded-xl border border-stone-200 p-4 transition hover:border-orange-200 ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      }`}
    >
      <span>
        <span className="block text-sm font-semibold text-stone-800">
          {title}
        </span>
        <span className="mt-1 block text-xs text-stone-500">{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-orange-600"
      />
    </label>
  );
}

export default function AdminSettingsPage() {
  const [form, setForm] = useState<SettingsForm>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const loadControllerRef = useRef<AbortController | null>(null);
  const saveInProgressRef = useRef(false);
  const mountedRef = useRef(false);

  const loadSettings = useCallback(async () => {
    loadControllerRef.current?.abort();

    const controller = new AbortController();
    loadControllerRef.current = controller;

    setLoading(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await apiRequest<SettingsResponse>("/admin/settings", {
        signal: controller.signal,
      });

      if (controller.signal.aborted || !mountedRef.current) return;

      setForm(settingsToForm(response.settings));
    } catch (err) {
      if (controller.signal.aborted || !mountedRef.current) return;

      setError(
        err instanceof Error ? err.message : "Unable to load store settings.",
      );
    } finally {
      if (!controller.signal.aborted && mountedRef.current) {
        setLoading(false);
        loadControllerRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const timeoutId = window.setTimeout(() => {
      void loadSettings();
    }, 0);

    return () => {
      mountedRef.current = false;
      window.clearTimeout(timeoutId);
      loadControllerRef.current?.abort();
      loadControllerRef.current = null;
    };
  }, [loadSettings]);

  const updateField = <K extends keyof SettingsForm>(
    field: K,
    value: SettingsForm[K],
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    setError("");
    setSuccessMessage("");
  };

  const handleRefresh = () => {
    if (loading || saving) return;
    void loadSettings();
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (saveInProgressRef.current) return;

    setError("");
    setSuccessMessage("");

    const storeName = form.storeName.trim();
    const country = form.country.trim();
    const currency = form.currency.trim().toUpperCase();
    const timezone = form.timezone.trim();

    if (!storeName) {
      setError("Store name is required.");
      return;
    }

    if (!country || !timezone) {
      setError("Country and timezone are required.");
      return;
    }

    if (!isValidTimezone(timezone)) {
      setError("Please enter a valid IANA timezone, such as Asia/Kolkata.");
      return;
    }

    if (!/^[A-Z]{3}$/.test(currency)) {
      setError("Currency must be a three-letter code such as INR.");
      return;
    }

    const gstRate = Number(form.gstRate);
    const deliveryCharge = Number(form.deliveryCharge);

    if (
      form.gstRate.trim() === "" ||
      !Number.isFinite(gstRate) ||
      gstRate < 0 ||
      gstRate > 100 ||
      Math.round(gstRate * 100) !== gstRate * 100
    ) {
      setError(
        "GST rate must be between 0 and 100, with at most two decimal places.",
      );
      return;
    }

    if (
      form.deliveryCharge.trim() === "" ||
      !Number.isFinite(deliveryCharge) ||
      deliveryCharge < 0 ||
      Math.round(deliveryCharge * 100) !== deliveryCharge * 100
    ) {
      setError(
        "Delivery charge must be non-negative, with at most two decimal places.",
      );
      return;
    }

    if (!form.allowHomeDelivery && !form.allowStorePickup) {
      setError("At least one fulfillment method must remain enabled.");
      return;
    }

    const payload = {
      storeName,
      businessName: form.businessName.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      addressLine: form.addressLine.trim() || null,
      city: form.city.trim() || null,
      state: form.state.trim() || null,
      postalCode: form.postalCode.trim() || null,
      country,
      gstin: form.gstin.trim().toUpperCase() || null,
      gstRate,
      deliveryCharge,
      allowHomeDelivery: form.allowHomeDelivery,
      allowStorePickup: form.allowStorePickup,
      isStoreOpen: form.isStoreOpen,
      currency,
      timezone,
    };

    saveInProgressRef.current = true;
    setSaving(true);

    try {
      const response = await apiRequest<SettingsMutationResponse>(
        "/admin/settings",
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );

      if (!mountedRef.current) return;

      setForm(settingsToForm(response.settings));
      setSuccessMessage(
        response.message || "Store settings updated successfully.",
      );
    } catch (err) {
      if (!mountedRef.current) return;

      setError(
        err instanceof Error ? err.message : "Unable to save store settings.",
      );
    } finally {
      saveInProgressRef.current = false;

      if (mountedRef.current) {
        setSaving(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">Store Settings</h2>
          <p className="mt-1 text-sm text-stone-500">
            Configure your BuildMart business information and store preferences.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading || saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
        >
          <CheckCircle2 size={19} className="shrink-0" />
          <p>{successMessage}</p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle size={19} className="shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Settings error</p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-5">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-48 animate-pulse rounded-2xl bg-white"
            />
          ))}
        </div>
      ) : !error || form.storeName ? (
        <form onSubmit={handleSave} className="space-y-5">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <SectionHeading
              icon={Store}
              title="Store Profile"
              description="Basic information displayed for your business."
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                id="storeName"
                label="Store Name"
                value={form.storeName}
                onChange={(value) => updateField("storeName", value)}
                placeholder="BuildMart"
                required
                maxLength={150}
              />

              <FormField
                id="businessName"
                label="Registered Business Name"
                value={form.businessName}
                onChange={(value) => updateField("businessName", value)}
                placeholder="Your registered business name"
                maxLength={255}
              />

              <FormField
                id="storeEmail"
                label="Store Email"
                type="email"
                value={form.email}
                onChange={(value) => updateField("email", value)}
                placeholder="support@example.com"
                maxLength={255}
              />

              <FormField
                id="storePhone"
                label="Store Phone"
                type="tel"
                value={form.phone}
                onChange={(value) => updateField("phone", value)}
                placeholder="+91 9876543210"
                maxLength={255}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <SectionHeading
              icon={MapPin}
              title="Business Address"
              description="Your registered or primary store address."
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <FormField
                  id="addressLine"
                  label="Address"
                  value={form.addressLine}
                  onChange={(value) => updateField("addressLine", value)}
                  placeholder="Building, street and area"
                  maxLength={255}
                />
              </div>

              <FormField
                id="city"
                label="City"
                value={form.city}
                onChange={(value) => updateField("city", value)}
                placeholder="Bengaluru"
              />

              <FormField
                id="state"
                label="State"
                value={form.state}
                onChange={(value) => updateField("state", value)}
                placeholder="Karnataka"
              />

              <FormField
                id="postalCode"
                label="Postal Code"
                value={form.postalCode}
                onChange={(value) => updateField("postalCode", value)}
                placeholder="560001"
              />

              <FormField
                id="country"
                label="Country"
                value={form.country}
                onChange={(value) => updateField("country", value)}
                placeholder="India"
                required
              />
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <SectionHeading
              icon={Receipt}
              title="Tax & GST Configuration"
              description="Configure the business tax registration and GST rate."
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                id="gstin"
                label="GSTIN"
                value={form.gstin}
                onChange={(value) => updateField("gstin", value.toUpperCase())}
                placeholder="Enter 15-character GSTIN"
                maxLength={15}
                hint="Leave blank if your business does not have a GSTIN."
              />

              <FormField
                id="gstRate"
                label="GST Rate (%)"
                type="number"
                value={form.gstRate}
                onChange={(value) => updateField("gstRate", value)}
                placeholder="18"
                required
              />
            </div>

            <div className="mt-4 rounded-xl bg-orange-50 p-4 text-sm text-orange-800">
              <p className="font-semibold">Tax configuration</p>
              <p className="mt-1 text-xs leading-5">
                The configured GST rate is used in customer checkout
                calculations.
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <SectionHeading
              icon={Truck}
              title="Delivery Configuration"
              description="Configure the delivery charge applied to home delivery orders."
            />

            <div className="max-w-md">
              <FormField
                id="deliveryCharge"
                label="Home Delivery Charge (₹)"
                type="number"
                value={form.deliveryCharge}
                onChange={(value) => updateField("deliveryCharge", value)}
                placeholder="100"
                required
                hint="Store pickup orders will not use this delivery charge."
              />
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <SectionHeading
              icon={Building2}
              title="Fulfillment Preferences"
              description="Choose which order fulfillment methods customers can use."
            />

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <ToggleField
                title="Home Delivery"
                description="Allow customers to receive orders at their address."
                checked={form.allowHomeDelivery}
                disabled={saving}
                onChange={(value) => updateField("allowHomeDelivery", value)}
              />

              <ToggleField
                title="Store Pickup"
                description="Allow customers to collect orders from the store."
                checked={form.allowStorePickup}
                disabled={saving}
                onChange={(value) => updateField("allowStorePickup", value)}
              />
            </div>

            {!form.allowHomeDelivery && !form.allowStorePickup && (
              <p className="mt-3 text-sm text-red-600">
                At least one fulfillment method must remain enabled.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <SectionHeading
              icon={SlidersHorizontal}
              title="Store Preferences"
              description="Configure your store availability and regional settings."
            />

            <div className="space-y-3">
              <ToggleField
                title="Store Open"
                description="Indicates whether the store is currently accepting orders."
                checked={form.isStoreOpen}
                disabled={saving}
                onChange={(value) => updateField("isStoreOpen", value)}
              />
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                id="currency"
                label="Currency Code"
                value={form.currency}
                onChange={(value) =>
                  updateField("currency", value.toUpperCase())
                }
                placeholder="INR"
                required
                maxLength={3}
                hint="Use a three-letter ISO currency code. Payment gateway transactions remain in INR."
              />

              <FormField
                id="timezone"
                label="Timezone"
                value={form.timezone}
                onChange={(value) => updateField("timezone", value)}
                placeholder="Asia/Kolkata"
                required
                maxLength={150}
                hint="Example: Asia/Kolkata"
              />
            </div>
          </section>

          <div className="sticky bottom-4 z-20 flex flex-col justify-between gap-3 rounded-2xl border border-stone-200 bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center">
            <p className="text-xs text-stone-500">
              Changes are saved to your BuildMart database.
            </p>

            <button
              type="submit"
              disabled={saving || loading}
              aria-busy={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <RefreshCw size={17} className="animate-spin" />
              ) : (
                <Save size={17} />
              )}
              {saving ? "Saving Settings..." : "Save Settings"}
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-2xl border border-stone-200 bg-white px-5 py-12 text-center">
          <Settings size={32} className="mx-auto text-stone-400" />
          <h3 className="mt-3 font-semibold text-stone-900">
            Settings could not be loaded
          </h3>
          <button
            type="button"
            onClick={handleRefresh}
            className="mt-4 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Try Again
          </button>
        </div>
      )}
    </div>
  );
}
