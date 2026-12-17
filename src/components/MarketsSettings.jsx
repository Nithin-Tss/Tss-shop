import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Coins,
  Eye,
  Globe,
  Info,
  MapPin,
  Pencil,
  Plus,
  Power,
  ShieldAlert,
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

const secondaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const primaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-600/90 disabled:cursor-not-allowed disabled:opacity-60";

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

function GuidanceIndicator({ ready, label }) {
  if (ready) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
        style={{ backgroundColor: "#ECFDF3", color: "#067647" }}
      >
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
      <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
      {label}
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
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white text-ink shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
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
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100"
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
          <Link to="/admin/online-store/catalogues" className={secondaryButton}>
            Open Catalogs
          </Link>
          <button type="button" onClick={onClose} className={primaryButton}>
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

  const activeMarketsCount = useMemo(
    () => configuredMarkets.filter((market) => market.status === "active").length,
    [configuredMarkets]
  );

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

  const overviewCards = [
    {
      label: "Total markets",
      value: loading ? "—" : String(configuredMarkets.length),
      hint:
        configuredMarkets.length === 0
          ? "No markets assigned in catalogs"
          : "Derived from catalog market assignments",
      icon: Globe,
    },
    {
      label: "Active markets",
      value: loading ? "—" : String(activeMarketsCount),
      hint:
        configuredMarkets.length === 0
          ? "Requires active catalog market"
          : `${configuredMarkets.length - activeMarketsCount} draft`,
      icon: CheckCircle2,
    },
    {
      label: "Supported currencies",
      value: loading ? "—" : String(storeCurrencies.length),
      hint: storeCurrencies.length > 0 ? storeCurrencies.join(", ") : "Not configured",
      icon: Coins,
    },
    {
      label: "Shipping destination coverage",
      value: loading ? "—" : canManageShipping ? String(shippingCountries.length) : "—",
      hint: !canManageShipping
        ? "Requires shipping permission"
        : shippingCountries.length > 0
          ? `${shippingCountries.length} ${shippingCountries.length === 1 ? "country" : "countries"} covered`
          : "No shipping zones configured",
      icon: MapPin,
    },
  ];

  return (
    <div className="min-w-0 space-y-6">
      {/* HEADER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Globe className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-ink">Markets</h2>
                <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  Read-only overview
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Manage regional selling markets, currencies, and market-assigned catalogs for your
                store.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenSection?.("General")}
              className={secondaryButton}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to General
            </button>
            <button
              type="button"
              disabled
              title="Adding standalone markets requires backend market management APIs"
              className={primaryButton}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add market
            </button>
          </div>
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

      {/* OVERVIEW CARDS */}
      <section
        aria-label="Markets overview"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {overviewCards.map((card) => {
          const CardIcon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <CardIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-ink">{card.value}</p>
              <p className="mt-1 truncate text-xs text-slate-500" title={card.hint}>
                {card.hint}
              </p>
            </div>
          );
        })}
      </section>

      {/* MARKET MANAGEMENT SECTION */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="space-y-3 p-5" aria-busy="true">
            <div className="h-5 w-40 animate-pulse rounded bg-slate-200" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : configuredMarkets.length === 0 ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center px-6 py-10 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-600">
              <Globe className="h-6 w-6" aria-hidden="true" />
            </div>

            <h3 className="mt-4 text-base font-semibold text-ink">No markets configured</h3>

            <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">
              This store does not have any catalog-assigned markets yet. Standalone market creation
              requires backend market APIs, or you can assign market names to catalogs and configure
              currencies and shipping zones.
            </p>

            {canViewCatalogs && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <Link to="/admin/online-store/catalogues" className={primaryButton}>
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  Open Catalogs
                </Link>
              </div>
            )}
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
                  className="text-xs font-medium text-orange-600 underline hover:text-orange-600/80"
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
                    <tr key={market.id} className="transition hover:bg-slate-50/70">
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
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-ink transition hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            View
                          </button>
                          <button
                            type="button"
                            disabled
                            title="Editing markets requires backend market APIs"
                            aria-label={`Edit ${market.name} (unavailable)`}
                            className="cursor-not-allowed rounded-lg border border-slate-200 p-1.5 text-slate-400 opacity-50"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled
                            title="Activating or deactivating markets requires backend market APIs"
                            aria-label={`Toggle ${market.name} status (unavailable)`}
                            className="cursor-not-allowed rounded-lg border border-slate-200 p-1.5 text-slate-400 opacity-50"
                          >
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled
                            title="Deleting markets requires backend market APIs"
                            aria-label={`Delete ${market.name} (unavailable)`}
                            className="cursor-not-allowed rounded-lg border border-slate-200 p-1.5 text-slate-400 opacity-50"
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
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      View details
                    </button>
                    <button
                      type="button"
                      disabled
                      title="Editing markets requires backend market APIs"
                      className="cursor-not-allowed rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-400 opacity-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled
                      title="Deleting markets requires backend market APIs"
                      className="cursor-not-allowed rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-400 opacity-50"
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

      {/* STORE CURRENCY AND SHIPPING COVERAGE */}
      {!loading && storeData && (
        <section
          aria-labelledby="store-market-context-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 id="store-market-context-heading" className="text-sm font-semibold text-ink">
                Store currency &amp; shipping coverage
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Live currency and destination configuration from General and Shipping settings.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpenSection?.("General")}
                className="text-xs font-medium text-orange-600 underline hover:text-orange-600/80"
              >
                Edit currency in General
              </button>
              <button
                type="button"
                onClick={() => onOpenSection?.("Shipping and delivery")}
                className="text-xs font-medium text-orange-600 underline hover:text-orange-600/80"
              >
                Manage shipping zones
              </button>
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs font-medium text-slate-500">Backup region</dt>
                <GuidanceIndicator
                  ready={Boolean(storeData.backupRegion)}
                  label={storeData.backupRegion ? "Configured" : "Not set"}
                />
              </div>
              <dd className="mt-2 text-sm font-semibold text-ink">
                {storeData.backupRegion || "Not set"}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs font-medium text-slate-500">Storefront currencies</dt>
                <GuidanceIndicator
                  ready={storeCurrencies.length > 0}
                  label={storeCurrencies.length > 0 ? "Configured" : "Unconfigured"}
                />
              </div>
              <dd className="mt-2 text-sm font-semibold text-ink">
                {storeCurrencies.length > 0 ? storeCurrencies.join(", ") : "Not configured"}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs font-medium text-slate-500">Shipping countries</dt>
                <GuidanceIndicator
                  ready={canManageShipping && shippingCountries.length > 0}
                  label={
                    !canManageShipping
                      ? "Restricted"
                      : shippingCountries.length > 0
                        ? "Configured"
                        : "Unconfigured"
                  }
                />
              </div>
              <dd className="mt-2 text-sm font-semibold text-ink">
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

      {/* MARKET SETUP GUIDANCE */}
      <section
        aria-labelledby="market-guidance-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Info className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <h3 id="market-guidance-heading" className="text-sm font-semibold text-ink">
                Market setup guidance
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                Dedicated backend APIs for creating, editing, activating, or deleting standalone
                markets are not available yet. Unsupported actions remain disabled until backend
                market endpoints are added.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <span className="text-xs font-medium text-ink">
                  Store currency &amp; backup region
                </span>
                <GuidanceIndicator
                  ready={storeCurrencies.length > 0 && Boolean(storeData?.backupRegion)}
                  label={
                    storeCurrencies.length > 0 && Boolean(storeData?.backupRegion)
                      ? "Ready"
                      : "Needs setup"
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <span className="text-xs font-medium text-ink">Shipping destination zones</span>
                <GuidanceIndicator
                  ready={canManageShipping && shippingCountries.length > 0}
                  label={
                    !canManageShipping
                      ? "No access"
                      : shippingCountries.length > 0
                        ? "Ready"
                        : "Needs setup"
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <span className="text-xs font-medium text-ink">Catalog market assignments</span>
                <GuidanceIndicator
                  ready={configuredMarkets.length > 0}
                  label={configuredMarkets.length > 0 ? "Active" : "None assigned"}
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <span className="text-xs font-medium text-ink">Standalone Market CRUD API</span>
                <GuidanceIndicator ready={false} label="Unavailable" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <MarketDetailsModal market={selectedMarket} onClose={() => setSelectedMarket(null)} />
    </div>
  );
}
