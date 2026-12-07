import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Eye,
  Globe,
  Info,
  Pencil,
  Plus,
  Power,
  Trash2,
  X,
} from "lucide-react";
import { apiGet } from "@/lib/api";
import { getActiveStore, storeCan, useSession } from "@/lib/auth";

/*
 * Settings → Markets.
 *
 * No dedicated /api/v1/markets/ CRUD API exists on the backend yet.
 * Where permitted, this page inspects existing store settings
 * (/api/v1/stores/<id>/), catalog market assignments (/api/v1/catalog/catalogues/),
 * and shipping zones (/api/v1/delivery/zones/) to display any configured market
 * entries honestly, while clearly disabling unsupported write operations.
 */

const GOLD_ACCENT = "#B08D57";
const GOLD_TEXT = "#8F6B32";
const GOLD_SOFT_BG = "#FBF4E8";
const GOLD_BORDER = "rgba(176, 141, 87, 0.35)";

function StatusBadge({ status }) {
  const active = String(status || "").toLowerCase() === "active";
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
      style={
        active
          ? { backgroundColor: "#ECFDF3", color: "#067647" }
          : { backgroundColor: "#F1F5F9", color: "#475569" }
      }
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: active ? "#12B76A" : "#94A3B8" }}
        aria-hidden="true"
      />
      {active ? "Active" : "Draft"}
    </span>
  );
}

function MarketDetailsModal({ market, onClose }) {
  useEffect(() => {
    if (!market) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [market, onClose]);

  if (!market) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="market-detail-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: GOLD_SOFT_BG,
                color: GOLD_TEXT,
                border: `1px solid ${GOLD_BORDER}`,
              }}
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 id="market-detail-title" className="truncate text-base font-semibold text-ink">
              {market.name}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close market details"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm">
          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-slate-500">Status</dt>
              <dd className="mt-1">
                <StatusBadge status={market.status} />
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Currency</dt>
              <dd className="mt-1 font-semibold text-ink">{market.currency}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500">Countries / regions</dt>
              <dd className="mt-1 text-slate-700">{market.regionsLabel}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500">Source</dt>
              <dd className="mt-1 text-xs text-slate-600">{market.sourceLabel}</dd>
            </div>
          </dl>

          {market.catalogs.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Linked catalogs ({market.catalogs.length})
              </p>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {market.catalogs.map((cat) => (
                  <li
                    key={cat.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <span className="truncate font-medium text-ink">{cat.name}</span>
                    <span className="shrink-0 text-slate-500">
                      {cat.products_count ?? 0} products
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5">
          <Link
            to="/admin/online-store/catalogues"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-ink hover:bg-slate-50"
          >
            Open Catalogs
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
            style={{ backgroundColor: GOLD_ACCENT }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default function MarketsSettings({ onOpenSection }) {
  const session = useSession();
  const activeStore = getActiveStore(session);
  const storeId = activeStore?.storeId || "";

  const canViewCatalogs = storeCan(activeStore, "products.view");
  const canManageShipping = storeCan(activeStore, "shipping.manage");

  const [state, setState] = useState({
    storeId: "",
    storeData: null,
    catalogs: [],
    zones: [],
    error: "",
  });
  const [selectedMarket, setSelectedMarket] = useState(null);

  useEffect(() => {
    if (!storeId) return undefined;
    let cancelled = false;

    Promise.all([
      apiGet(`/api/v1/stores/${storeId}/`),
      canViewCatalogs ? apiGet("/api/v1/catalog/catalogues/") : Promise.resolve(null),
      canManageShipping ? apiGet("/api/v1/delivery/zones/") : Promise.resolve(null),
    ]).then(([storeRes, catalogsRes, zonesRes]) => {
      if (cancelled) return;
      const catRows = catalogsRes?.ok ? (catalogsRes.data?.results ?? catalogsRes.data ?? []) : [];
      const zoneRows = zonesRes?.ok ? (zonesRes.data?.results ?? zonesRes.data ?? []) : [];
      setState({
        storeId,
        storeData: storeRes.ok ? storeRes.data : null,
        catalogs: Array.isArray(catRows) ? catRows : [],
        zones: Array.isArray(zoneRows) ? zoneRows : [],
        error: storeRes.ok ? "" : storeRes.error || "Could not load store market details.",
      });
    });

    return () => {
      cancelled = true;
    };
  }, [storeId, canViewCatalogs, canManageShipping]);

  const loading = Boolean(storeId) && state.storeId !== storeId;
  const storeData = state.storeId === storeId ? state.storeData : null;
  const catalogs = useMemo(
    () => (state.storeId === storeId ? state.catalogs : []),
    [state, storeId]
  );
  const zones = useMemo(() => (state.storeId === storeId ? state.zones : []), [state, storeId]);
  const error = state.storeId === storeId ? state.error : "";

  const configuredMarkets = useMemo(() => {
    const map = new Map();
    const fallbackCurrency = storeData?.currency || storeData?.baseCurrency || "—";

    catalogs.forEach((cat) => {
      const names = Array.isArray(cat.markets) ? cat.markets : [];
      names.forEach((rawName) => {
        const name = String(rawName || "").trim();
        if (!name) return;
        const key = name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: key,
            name,
            regionsLabel: name,
            currency: cat.currency_code || fallbackCurrency,
            status: cat.status === "active" ? "active" : "draft",
            sourceLabel: "Assigned via Catalogs",
            catalogs: [],
          });
        }
        const entry = map.get(key);
        entry.catalogs.push(cat);
        if (cat.status === "active") entry.status = "active";
        if (cat.currency_code && entry.currency === fallbackCurrency) {
          entry.currency = cat.currency_code;
        }
      });
    });

    return Array.from(map.values());
  }, [catalogs, storeData]);

  const shippingCountries = useMemo(() => {
    const set = new Set();
    zones.forEach((z) => {
      (z.locations || []).forEach((loc) => {
        if (loc?.country) set.add(loc.country);
      });
    });
    return Array.from(set);
  }, [zones]);

  const storeCurrencies = useMemo(() => {
    if (!storeData) return [];
    const base = storeData.currency || storeData.baseCurrency;
    const enabled = Array.isArray(storeData.enabledCurrencies) ? storeData.enabledCurrencies : [];
    return storeData.multiCurrencyEnabled
      ? Array.from(new Set([base, ...enabled].filter(Boolean)))
      : [base].filter(Boolean);
  }, [storeData]);

  return (
    <div className="min-w-0 space-y-5">
      {/* PAGE HEADER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: GOLD_SOFT_BG,
                color: GOLD_TEXT,
                border: `1px solid ${GOLD_BORDER}`,
              }}
            >
              <Globe className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-ink">Markets</h2>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: GOLD_SOFT_BG,
                    color: GOLD_TEXT,
                    border: `1px solid ${GOLD_BORDER}`,
                  }}
                >
                  Read-only overview
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Manage regional selling markets, currencies, and market-assigned catalogs for your
                store.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenSection?.("General")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-ink transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to General
            </button>
            <button
              type="button"
              disabled
              title="Adding standalone markets requires backend market management APIs"
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold text-white opacity-55"
              style={{ backgroundColor: GOLD_ACCENT }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add market
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <p>
            Dedicated backend APIs for creating, editing, activating, or deleting store markets are
            not available yet. Unsupported actions remain disabled; market-linked catalogs, store
            currencies, and shipping destinations are shown live below.
          </p>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* STORE REGION & CURRENCY CONTEXT */}
      {!loading && storeData && (
        <section
          aria-labelledby="store-market-context-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="store-market-context-heading" className="text-sm font-semibold text-ink">
              Store currency &amp; shipping coverage
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenSection?.("General")}
                className="text-xs font-medium underline hover:opacity-80"
                style={{ color: GOLD_TEXT }}
              >
                Edit currency in General
              </button>
              <button
                type="button"
                onClick={() => onOpenSection?.("Shipping and delivery")}
                className="text-xs font-medium underline hover:opacity-80"
                style={{ color: GOLD_TEXT }}
              >
                Manage shipping zones
              </button>
            </div>
          </div>

          <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <dt className="text-xs font-medium text-slate-500">Backup region</dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {storeData.backupRegion || "Not set"}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <dt className="text-xs font-medium text-slate-500">Storefront currencies</dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {storeCurrencies.length > 0 ? storeCurrencies.join(", ") : "Not configured"}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <dt className="text-xs font-medium text-slate-500">Shipping countries</dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {shippingCountries.length > 0
                  ? shippingCountries.join(", ")
                  : canManageShipping
                    ? "None configured"
                    : "Requires shipping permission"}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* MARKETS MANAGEMENT LIST OR EMPTY STATE */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="space-y-3 p-5" aria-busy="true">
            <div className="h-5 w-40 animate-pulse rounded bg-slate-200" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : configuredMarkets.length === 0 ? (
          <div className="flex min-h-[340px] flex-col items-center justify-center px-6 py-12 text-center">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-full"
              style={{
                backgroundColor: GOLD_SOFT_BG,
                color: GOLD_TEXT,
                border: `1px solid ${GOLD_BORDER}`,
              }}
            >
              <Globe className="h-7 w-7" aria-hidden="true" />
            </div>

            <h3 className="mt-5 text-lg font-semibold text-ink">No markets configured</h3>

            <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
              This store does not have any markets configured yet. Standalone market creation
              requires backend market APIs, or you can assign market names to catalogs and configure
              store currencies in General settings.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenSection?.("General")}
                className="rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
                style={{ backgroundColor: GOLD_ACCENT }}
              >
                Back to General
              </button>
              {canViewCatalogs && (
                <Link
                  to="/admin/online-store/catalogues"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-slate-50"
                >
                  <BookOpen className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  Open Catalogs
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Configured markets ({configuredMarkets.length})
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Markets currently referenced in your store&apos;s catalogs.
                </p>
              </div>
              {canViewCatalogs && (
                <Link
                  to="/admin/online-store/catalogues"
                  className="text-xs font-medium underline hover:opacity-80"
                  style={{ color: GOLD_TEXT }}
                >
                  Manage in Catalogs
                </Link>
              )}
            </div>

            {/* DESKTOP / TABLET TABLE */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Market</th>
                    <th className="px-5 py-3">Countries / regions</th>
                    <th className="px-5 py-3">Currency</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {configuredMarkets.map((market) => (
                    <tr key={market.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-medium text-ink">{market.name}</td>
                      <td className="px-5 py-3.5 text-slate-600">{market.regionsLabel}</td>
                      <td className="px-5 py-3.5 font-medium text-ink">{market.currency}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={market.status} />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedMarket(market)}
                            title="View market details"
                            aria-label={`View details for ${market.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            View
                          </button>
                          <button
                            type="button"
                            disabled
                            title="Editing markets requires backend market APIs"
                            aria-label={`Edit ${market.name} (unavailable)`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 opacity-50 cursor-not-allowed"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled
                            title="Activating or deactivating markets requires backend market APIs"
                            aria-label={`Toggle ${market.name} status (unavailable)`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 opacity-50 cursor-not-allowed"
                          >
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled
                            title="Deleting markets requires backend market APIs"
                            aria-label={`Delete ${market.name} (unavailable)`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 opacity-50 cursor-not-allowed"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* MOBILE CARDS (<= 639px) */}
            <ul className="divide-y divide-slate-100 sm:hidden">
              {configuredMarkets.map((market) => (
                <li key={market.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{market.name}</p>
                      <p className="text-xs text-slate-500">
                        {market.regionsLabel} · {market.currency}
                      </p>
                    </div>
                    <StatusBadge status={market.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedMarket(market)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      View details
                    </button>
                    <button
                      type="button"
                      disabled
                      title="Editing markets requires backend market APIs"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-400 opacity-50 cursor-not-allowed"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled
                      title="Deleting markets requires backend market APIs"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-400 opacity-50 cursor-not-allowed"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <MarketDetailsModal market={selectedMarket} onClose={() => setSelectedMarket(null)} />
    </div>
  );
}
