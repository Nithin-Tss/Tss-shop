import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Building2,
  CreditCard,
  Download,
  FileText,
  Info,
  Layers,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
} from "lucide-react";
import ConfirmationModal from "@/components/ConfirmationModal";
import { apiGet } from "@/lib/api";
import { ALL_COUNTRIES, findCountry } from "@/lib/countries";
import { getActiveStore, useSession } from "@/lib/auth";

/*
 * Settings → Billing.
 *
 * No subscription billing, payment-method vault, or invoice API exists on the backend yet.
 * Active store metadata (name, contact email, phone, address, currency) is read from
 * GET /api/v1/stores/<storeId>/; unsupported billing sections display explicit unavailable/empty
 * states and never fabricate invoices, card details, or permanent saves.
 */

const EMPTY_FORM = {
  businessName: "",
  billingEmail: "",
  contactNumber: "",
  billingAddress: "",
  city: "",
  state: "",
  country: "",
  postalCode: "",
  taxId: "",
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none transition focus:border-slate-500 focus:ring-1 focus:ring-slate-300 disabled:bg-slate-50 disabled:text-slate-500";
const secondaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const primaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-600/90 disabled:cursor-not-allowed disabled:opacity-60";

const STATUS_BADGE_STYLES = {
  paid: { bg: "#ECFDF3", text: "#067647", dot: "#12B76A" },
  pending: { bg: "#FEF3C7", text: "#92400E", dot: "#D97706" },
  failed: { bg: "#FEF2F2", text: "#B42318", dot: "#D92D20" },
};

function UnavailableTag({ children = "Backend required" }) {
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
      {children}
    </span>
  );
}

function isValidInvoiceUrl(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function buildInitialForm(storeData, activeStore) {
  const source = storeData || activeStore;
  const matchedCountry = source?.backupRegion ? findCountry(source.backupRegion) : null;
  return {
    businessName: source?.storeName || "",
    billingEmail: source?.contactEmail || "",
    contactNumber: source?.phone || "",
    billingAddress: source?.address || "",
    city: "",
    state: "",
    country: matchedCountry?.name || "",
    postalCode: "",
    taxId: "",
  };
}

function InvoiceStatusBadge({ status }) {
  const normalized = String(status || "").toLowerCase();
  const tone = STATUS_BADGE_STYLES[normalized] || {
    bg: "#F1F5F9",
    text: "#475569",
    dot: "#94A3B8",
  };
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
      style={{ backgroundColor: tone.bg, color: tone.text }}
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: tone.dot }}
        aria-hidden="true"
      />
      {status || "Unknown"}
    </span>
  );
}

export default function BillingSettings({ onOpenSection, invoices = [], paymentMethods = [] }) {
  const navigate = useNavigate();
  const session = useSession();
  const activeStore = getActiveStore(session);
  const storeId = activeStore?.storeId || "";

  const [storeState, setStoreState] = useState({
    storeId: "",
    data: null,
    error: "",
  });
  const [reloadTick, setReloadTick] = useState(0);

  const [draftState, setDraftState] = useState({
    storeId: "",
    edited: false,
    values: EMPTY_FORM,
  });

  const [formError, setFormError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [unsupportedModal, setUnsupportedModal] = useState(null);

  useEffect(() => {
    if (!storeId) return undefined;
    let cancelled = false;
    apiGet(`/api/v1/stores/${storeId}/`).then((res) => {
      if (cancelled) return;
      if (res.ok && res.data) {
        setStoreState({ storeId, data: res.data, error: "" });
      } else {
        setStoreState({
          storeId,
          data: null,
          error: res.error || "Could not load store billing context.",
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [storeId, reloadTick]);

  const loading = Boolean(storeId) && storeState.storeId !== storeId;
  const storeData = storeState.storeId === storeId ? storeState.data : null;
  const loadError = storeState.storeId === storeId ? storeState.error : "";

  const formValues =
    draftState.storeId === storeId && draftState.edited
      ? draftState.values
      : buildInitialForm(storeData, activeStore);

  const resolvedStore = storeData || activeStore;
  const storeCurrency = resolvedStore?.currency || resolvedStore?.baseCurrency || "";

  const setField = (key) => (e) => {
    const nextValue = e.target.value;
    setFormError("");
    setActionNotice("");
    setDraftState({
      storeId,
      edited: true,
      values: {
        ...formValues,
        [key]: nextValue,
      },
    });
  };

  const handleResetForm = () => {
    setFormError("");
    setActionNotice("");
    setDraftState({
      storeId,
      edited: false,
      values: buildInitialForm(storeData, activeStore),
    });
  };

  const handleSubmitBillingInfo = (e) => {
    e.preventDefault();
    setFormError("");
    const email = formValues.billingEmail.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError("Enter a valid billing email address.");
      return;
    }
    setActionNotice(
      "Billing profile saving is frontend-only right now. Connecting a backend billing API is required before billing address and tax ID changes are saved permanently."
    );
  };

  const handleViewPlan = () => {
    if (onOpenSection) {
      onOpenSection("Plan");
    } else {
      navigate("/admin/settings?section=Plan");
    }
  };

  const openUnsupportedAction = (title, description) => {
    setActionNotice("");
    setUnsupportedModal({ title, description });
  };

  const handleDownloadInvoice = (invoice) => {
    if (!isValidInvoiceUrl(invoice?.invoiceUrl)) {
      setActionNotice("This invoice does not have a valid download URL.");
      return;
    }
    window.open(invoice.invoiceUrl, "_blank", "noopener,noreferrer");
  };

  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  const safePaymentMethods = Array.isArray(paymentMethods) ? paymentMethods : [];

  return (
    <div className="min-w-0 space-y-5">
      {/* BACKEND INTEGRATION NOTICE */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3.5 text-sm text-slate-700"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-medium text-ink">Billing &amp; invoice APIs are not connected yet</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
            Store details and currency are loaded from your active store where available. Payment
            methods, subscription billing history, and permanent billing-profile updates require
            backend integration.
          </p>
        </div>
      </div>

      {actionNotice && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {actionNotice}
        </div>
      )}

      {!storeId && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
          Select a store to view billing information.
        </div>
      )}

      {/* A. BILLING OVERVIEW */}
      <section
        aria-labelledby="billing-overview-heading"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Receipt className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <h2 id="billing-overview-heading" className="text-base font-semibold text-ink">
                Billing overview
              </h2>
              <UnavailableTag>Subscription API pending</UnavailableTag>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {resolvedStore?.storeName
                ? `Billing summary for ${resolvedStore.storeName}`
                : "Subscription billing summary for the active store."}
            </p>
          </div>
          <button type="button" onClick={handleViewPlan} className={secondaryButton}>
            <Layers className="h-4 w-4" aria-hidden="true" />
            View Plan Settings
          </button>
        </div>

        <div className="p-5">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div key={idx} className="animate-pulse rounded-xl border border-slate-200 p-3.5">
                  <div className="h-3 w-24 rounded bg-slate-200" />
                  <div className="mt-2 h-4 w-32 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : (
            <dl
              className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-3"
              data-testid="billing-overview-grid"
            >
              <div>
                <dt className="text-xs font-medium text-slate-500">Current plan</dt>
                <dd className="mt-1 text-sm font-semibold text-ink" data-testid="billing-plan-name">
                  Starter <span className="text-xs font-normal text-slate-500">(Demo preview)</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Billing status</dt>
                <dd
                  className="mt-1 text-sm font-medium text-slate-600"
                  data-testid="billing-status"
                >
                  Not available
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Billing cycle</dt>
                <dd className="mt-1 text-sm font-medium text-slate-600" data-testid="billing-cycle">
                  Not configured
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Next billing date</dt>
                <dd
                  className="mt-1 text-sm font-medium text-slate-600"
                  data-testid="billing-next-date"
                >
                  Not available
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Current billing amount</dt>
                <dd
                  className="mt-1 text-sm font-medium text-slate-600"
                  data-testid="billing-amount"
                >
                  Not available
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Currency</dt>
                <dd className="mt-1 text-sm font-semibold text-ink" data-testid="billing-currency">
                  {storeCurrency || "Not configured"}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      {/* B. BILLING INFORMATION */}
      <section
        aria-labelledby="billing-info-heading"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Building2 className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <h2 id="billing-info-heading" className="text-base font-semibold text-ink">
                Billing information
              </h2>
              <UnavailableTag>Frontend preview</UnavailableTag>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Company details and tax registration used on platform billing invoices. Changes are
              not saved permanently until a billing profile endpoint is added.
            </p>
          </div>
        </div>

        <form noValidate onSubmit={handleSubmitBillingInfo} className="space-y-4 p-5">
          {formError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">
                Business / company name
              </span>
              <input
                type="text"
                value={formValues.businessName}
                onChange={setField("businessName")}
                placeholder="Enter business or company name"
                disabled={!storeId || loading}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">Billing email</span>
              <input
                type="email"
                value={formValues.billingEmail}
                onChange={setField("billingEmail")}
                placeholder="billing@company.com"
                disabled={!storeId || loading}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">Contact number</span>
              <input
                type="tel"
                value={formValues.contactNumber}
                onChange={setField("contactNumber")}
                placeholder="Enter contact phone number"
                disabled={!storeId || loading}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">
                GSTIN / Tax ID (optional)
              </span>
              <input
                type="text"
                value={formValues.taxId}
                onChange={setField("taxId")}
                placeholder="e.g. 22AAAAA0000A1Z5 or ABN / VAT ID"
                disabled={!storeId || loading}
                className={inputClass}
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-medium text-slate-700">Billing address</span>
              <input
                type="text"
                value={formValues.billingAddress}
                onChange={setField("billingAddress")}
                placeholder="Street address, suite, or building"
                disabled={!storeId || loading}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">City</span>
              <input
                type="text"
                value={formValues.city}
                onChange={setField("city")}
                placeholder="City"
                disabled={!storeId || loading}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">State</span>
              <input
                type="text"
                value={formValues.state}
                onChange={setField("state")}
                placeholder="State or province"
                disabled={!storeId || loading}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">Country</span>
              <select
                value={formValues.country}
                onChange={setField("country")}
                disabled={!storeId || loading}
                className={inputClass}
              >
                <option value="">Select country</option>
                {ALL_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">Postal code</span>
              <input
                type="text"
                value={formValues.postalCode}
                onChange={setField("postalCode")}
                placeholder="Postal / ZIP code"
                disabled={!storeId || loading}
                className={inputClass}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              Frontend-only form: changes are held in this view only until billing APIs are added.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetForm}
                disabled={!storeId || loading}
                className={secondaryButton}
              >
                Reset
              </button>
              <button type="submit" disabled={!storeId || loading} className={primaryButton}>
                Update billing information
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* C. PAYMENT METHODS */}
      <section
        aria-labelledby="payment-methods-heading"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CreditCard className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <h2 id="payment-methods-heading" className="text-base font-semibold text-ink">
                Payment methods
              </h2>
              <UnavailableTag>Unavailable</UnavailableTag>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Manage how your store pays for subscription charges and platform fees.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!storeId}
              onClick={() =>
                openUnsupportedAction(
                  "Manage payment methods",
                  "Payment method tokenization and management endpoints are not connected yet. Backend integration with a payment processor is required before adding or changing cards."
                )
              }
              className={secondaryButton}
            >
              Manage payment methods
            </button>
            <button
              type="button"
              disabled={!storeId}
              onClick={() =>
                openUnsupportedAction(
                  "Add payment method",
                  "Adding a payment method requires a connected billing backend and tokenized payment setup. Raw card numbers and CVVs are never collected here."
                )
              }
              className={primaryButton}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add payment method
            </button>
          </div>
        </div>

        <div className="p-5">
          {safePaymentMethods.length === 0 ? (
            <div
              className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-8 text-center"
              data-testid="payment-methods-empty"
            >
              <CreditCard className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-medium text-ink">No payment methods available</p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Payment method APIs are not connected yet. Once enabled, your saved payment method
                type, masked details, and default billing indicator will appear here.
              </p>
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  disabled
                  title="No saved payment method to remove"
                  className={secondaryButton}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove payment method
                </button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
              {safePaymentMethods.map((method) => (
                <li
                  key={method.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">{method.type || "Card"}</span>
                      <span className="font-mono text-xs text-slate-600">
                        {method.maskedDetails}
                      </span>
                      {method.isDefault && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          Default
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openUnsupportedAction(
                        "Remove payment method",
                        "Removing payment methods requires backend billing integration."
                      )
                    }
                    className={secondaryButton}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove payment method
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* D. BILLING HISTORY */}
      <section
        aria-labelledby="billing-history-heading"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <h2 id="billing-history-heading" className="text-base font-semibold text-ink">
                Billing history
              </h2>
              <UnavailableTag>No invoice API</UnavailableTag>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Past subscription invoices and billing statements for this store.
            </p>
          </div>
          {safeInvoices.length > 0 && (
            <button
              type="button"
              onClick={() =>
                openUnsupportedAction(
                  "View invoices",
                  "Detailed invoice management requires backend billing integration."
                )
              }
              className={secondaryButton}
            >
              View invoices
            </button>
          )}
        </div>

        <div className="p-5">
          {loading ? (
            <div className="space-y-3" aria-busy="true">
              {[0, 1, 2].map((row) => (
                <div
                  key={row}
                  className="h-10 animate-pulse rounded-lg border border-slate-100 bg-slate-50"
                />
              ))}
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {loadError}
              </span>
              <button
                type="button"
                onClick={() => {
                  setStoreState({ storeId: "", data: null, error: "" });
                  setReloadTick((t) => t + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Invoice number</th>
                    <th className="px-4 py-3">Invoice date</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Payment status</th>
                    <th className="px-4 py-3 text-right">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {safeInvoices.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-sm text-slate-500"
                        data-testid="billing-history-empty"
                      >
                        No billing history available. Invoices will appear here once subscription
                        billing is connected to the backend.
                      </td>
                    </tr>
                  ) : (
                    safeInvoices.map((inv) => {
                      const canDownload = isValidInvoiceUrl(inv.invoiceUrl);
                      return (
                        <tr key={inv.id || inv.number} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                            {inv.number || "—"}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{inv.date || "—"}</td>
                          <td className="px-4 py-3 text-ink">{inv.description || "—"}</td>
                          <td className="px-4 py-3 font-medium text-ink">{inv.amount || "—"}</td>
                          <td className="px-4 py-3">
                            <InvoiceStatusBadge status={inv.status} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canDownload ? (
                              <button
                                type="button"
                                onClick={() => handleDownloadInvoice(inv)}
                                className={secondaryButton}
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                Download
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Unavailable</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <ConfirmationModal
        isOpen={Boolean(unsupportedModal)}
        onClose={() => setUnsupportedModal(null)}
        onConfirm={() => setUnsupportedModal(null)}
        isDestructive={false}
        title={unsupportedModal?.title || "Backend integration required"}
        message={unsupportedModal?.description || ""}
        confirmText="OK"
        cancelText="Close"
      />
    </div>
  );
}
