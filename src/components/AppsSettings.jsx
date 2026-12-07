import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Code2,
  ExternalLink,
  Eye,
  Heart,
  KeyRound,
  LayoutGrid,
  Shield,
  SlidersHorizontal,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import ConfirmationModal from "@/components/ConfirmationModal";
import { apiGet, apiPost, openStorefront } from "@/lib/api";
import { getActiveStore, storeCan, useCan, useSession } from "@/lib/auth";
import { loadApps, setAppInstalled, useAppsCatalog, useFlags } from "@/lib/featureFlags";

/*
 * Settings → Apps.
 *
 * Reuses the store's real installed apps catalog (/api/v1/apps/ via lib/featureFlags.js).
 * Supports viewing live app details/stats, opening/configuring installed apps, uninstalling via
 * /api/v1/apps/<key>/uninstall/, browsing /admin/apps, and jumping to existing API/Webhook
 * integration settings without duplicating them.
 */

const GOLD_ACCENT = "#B08D57";
const GOLD_TEXT = "#8F6B32";
const GOLD_SOFT_BG = "#FBF4E8";
const GOLD_BORDER = "rgba(176, 141, 87, 0.35)";
const DANGER_TEXT = "#D92D20";

const APP_ICONS = {
  wishlist: Heart,
};

function formatInstallDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function apiErrorMessage(res, fallback) {
  return res?.formError || Object.values(res?.fieldErrors || {})[0] || res?.error || fallback;
}

function InstalledPill() {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
      style={{ backgroundColor: "#ECFDF3", color: "#067647" }}
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: "#12B76A" }}
        aria-hidden="true"
      />
      Installed
    </span>
  );
}

function AppDetailsModal({ app, onClose, onConfigure }) {
  const [statsState, setStatsState] = useState({ key: "", data: null });

  useEffect(() => {
    if (!app?.installed) return undefined;
    let cancelled = false;
    apiGet(`/api/v1/apps/${app.key}/stats/`).then((res) => {
      if (cancelled) return;
      setStatsState({ key: app.key, data: res.ok ? res.data : null });
    });
    return () => {
      cancelled = true;
    };
  }, [app?.key, app?.installed]);

  useEffect(() => {
    if (!app) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [app, onClose]);

  if (!app) return null;

  const AppIcon = APP_ICONS[app.key] || LayoutGrid;
  const statsLoading = Boolean(app.installed) && statsState.key !== app.key;
  const stats = statsState.key === app.key ? statsState.data : null;
  const installedDate = formatInstallDate(app.installedAt);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-detail-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: GOLD_SOFT_BG,
                color: GOLD_TEXT,
                border: `1px solid ${GOLD_BORDER}`,
              }}
            >
              <AppIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 id="app-detail-title" className="truncate text-base font-semibold text-ink">
                  {app.name}
                </h3>
                <InstalledPill />
              </div>
              <p className="text-xs text-slate-500">
                {installedDate ? `Installed on ${installedDate}` : app.tagline}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close app details"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm">
          <p className="leading-relaxed text-slate-600">{app.description || app.tagline}</p>

          {app.key === "wishlist" && (
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <dt className="text-xs text-slate-500">Total saves</dt>
                <dd className="mt-1 text-lg font-semibold text-ink">
                  {statsLoading ? "…" : (stats?.savedItems ?? 0)}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <dt className="text-xs text-slate-500">Shoppers</dt>
                <dd className="mt-1 text-lg font-semibold text-ink">
                  {statsLoading ? "…" : (stats?.shoppersUsingWishlist ?? 0)}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <dt className="text-xs text-slate-500">Unique products</dt>
                <dd className="mt-1 text-lg font-semibold text-ink">
                  {statsLoading ? "…" : (stats?.productsSaved ?? 0)}
                </dd>
              </div>
            </dl>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5">
          <button
            type="button"
            onClick={() => openStorefront("/")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-ink hover:bg-slate-50"
          >
            View storefront
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onConfigure}
            className="rounded-lg px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
            style={{ backgroundColor: GOLD_ACCENT }}
          >
            Configure in theme
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AppsSettings({ onOpenSection }) {
  const navigate = useNavigate();
  const session = useSession();
  const activeStore = getActiveStore(session);
  const storeId = activeStore?.storeId || "";
  const canManage = useCan("settings.manage");
  const canViewApiKeys = storeCan(activeStore, "api_keys.view");
  const canManageWebhooks = storeCan(activeStore, "webhooks.manage");
  const flagsOn = useFlags();
  const catalog = useAppsCatalog();

  const [loadedStoreId, setLoadedStoreId] = useState("");
  const [detailApp, setDetailApp] = useState(null);
  const [uninstallTarget, setUninstallTarget] = useState(null);
  const [deleteDataOnUninstall, setDeleteDataOnUninstall] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!storeId) return undefined;
    let cancelled = false;
    loadApps().finally(() => {
      if (!cancelled) setLoadedStoreId(storeId);
    });
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  const loading = Boolean(storeId) && loadedStoreId !== storeId;
  const installedApps = catalog.filter((a) => a.installed);
  const recommendedCount = catalog.filter((a) => !a.installed).length;

  const handleOpenUninstall = (app) => {
    setError("");
    setNotice("");
    setDeleteDataOnUninstall(false);
    setUninstallTarget(app);
  };

  const handleConfirmUninstall = async () => {
    if (!uninstallTarget || busy) return;
    setBusy(true);
    setError("");
    const res = await apiPost(`/api/v1/apps/${uninstallTarget.key}/uninstall/`, {
      delete_data: deleteDataOnUninstall,
    });
    setBusy(false);

    if (!res.ok) {
      setError(apiErrorMessage(res, `Couldn't uninstall ${uninstallTarget.name}.`));
      return;
    }

    setAppInstalled(uninstallTarget.key, false, res.data);
    setNotice(
      deleteDataOnUninstall
        ? `${uninstallTarget.name} uninstalled and saved wishlists deleted.`
        : `${uninstallTarget.name} uninstalled.`
    );
    if (detailApp?.key === uninstallTarget.key) setDetailApp(null);
    setUninstallTarget(null);
  };

  const showApiKeysLink = canViewApiKeys && flagsOn("api_keys");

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
              <LayoutGrid className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink">Apps</h2>
              <p className="mt-1 text-sm text-slate-500">
                Manage your store applications and integrations.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenSection?.("General")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-ink transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to General
            </button>
            <Link
              to="/admin/apps"
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold text-white transition hover:opacity-90"
              style={{ backgroundColor: GOLD_ACCENT }}
            >
              Browse apps
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {notice}
        </div>
      )}

      {/* INSTALLED APPS */}
      <section
        aria-labelledby="installed-apps-heading"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 id="installed-apps-heading" className="text-sm font-semibold text-ink">
              Installed apps {!loading ? `(${installedApps.length})` : ""}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Applications currently active on {activeStore?.storeName || "this store"}.
            </p>
          </div>
          {recommendedCount > 0 && (
            <Link
              to="/admin/apps"
              className="text-xs font-medium underline hover:opacity-80"
              style={{ color: GOLD_TEXT }}
            >
              {recommendedCount} recommended app{recommendedCount === 1 ? "" : "s"} available
            </Link>
          )}
        </div>

        {loading ? (
          <div className="space-y-3 p-5" aria-busy="true">
            <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : installedApps.length === 0 ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center px-6 py-12 text-center">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-full"
              style={{
                backgroundColor: GOLD_SOFT_BG,
                color: GOLD_TEXT,
                border: `1px solid ${GOLD_BORDER}`,
              }}
            >
              <LayoutGrid className="h-7 w-7" aria-hidden="true" />
            </div>

            <h3 className="mt-5 text-lg font-semibold text-ink">No apps installed</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
              No applications are currently installed on your store. Browse available apps to add
              features to your storefront.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                to="/admin/apps"
                className="rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
                style={{ backgroundColor: GOLD_ACCENT }}
              >
                Browse apps
              </Link>
              <button
                type="button"
                onClick={() => onOpenSection?.("General")}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-slate-50"
              >
                Back to General
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {installedApps.map((app) => {
              const AppIcon = APP_ICONS[app.key] || LayoutGrid;
              const installedDate = formatInstallDate(app.installedAt);
              return (
                <li
                  key={app.key}
                  className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: GOLD_SOFT_BG,
                        color: GOLD_TEXT,
                        border: `1px solid ${GOLD_BORDER}`,
                      }}
                    >
                      <AppIcon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink">{app.name}</p>
                        {app.price && (
                          <span
                            className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                            style={{
                              backgroundColor: GOLD_SOFT_BG,
                              color: GOLD_TEXT,
                              border: `1px solid ${GOLD_BORDER}`,
                            }}
                          >
                            {app.price}
                          </span>
                        )}
                        <InstalledPill />
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {app.tagline || app.description}
                      </p>
                      {installedDate && (
                        <p className="mt-1 text-xs text-slate-400">Installed on {installedDate}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailApp(app)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("/admin/online-store/customize")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      Configure
                    </button>
                    <Link
                      to="/admin/apps"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
                    >
                      Open
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      disabled
                      title="Per-app permission scopes are not supported on the backend yet"
                      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-400 opacity-60"
                    >
                      <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                      Permissions
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleOpenUninstall(app)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-red-50"
                        style={{ color: DANGER_TEXT }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Uninstall
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* APP DEVELOPMENT & INTEGRATIONS */}
      <section
        aria-labelledby="app-dev-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
              <Code2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 id="app-dev-heading" className="text-sm font-semibold text-ink">
                App development &amp; integrations
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                Connect external integrations using existing store API keys and webhooks. Custom app
                registration and OAuth developer tools are not supported on the backend yet.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {showApiKeysLink && (
              <button
                type="button"
                onClick={() => onOpenSection?.("API keys")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                API keys
              </button>
            )}
            {canManageWebhooks && (
              <Link
                to="/admin/online-store/webhooks"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
              >
                <Webhook className="h-3.5 w-3.5" aria-hidden="true" />
                Webhooks
              </Link>
            )}
            <button
              type="button"
              disabled
              title="Custom app development portal requires backend developer APIs"
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-400 opacity-60"
            >
              Develop apps
            </button>
          </div>
        </div>
      </section>

      <AppDetailsModal
        app={detailApp}
        onClose={() => setDetailApp(null)}
        onConfigure={() => navigate("/admin/online-store/customize")}
      />

      <ConfirmationModal
        isOpen={Boolean(uninstallTarget)}
        onClose={() => !busy && setUninstallTarget(null)}
        onConfirm={handleConfirmUninstall}
        isLoading={busy}
        loadingText="Uninstalling..."
        isDestructive={deleteDataOnUninstall}
        confirmStyle={deleteDataOnUninstall ? { backgroundColor: DANGER_TEXT } : undefined}
        title={uninstallTarget ? `Uninstall ${uninstallTarget.name}?` : "Uninstall app?"}
        confirmText={deleteDataOnUninstall ? "Uninstall and delete" : "Uninstall"}
        message={
          <>
            {deleteDataOnUninstall
              ? `Uninstall ${uninstallTarget?.name}?`
              : `Uninstall ${uninstallTarget?.name}? Shoppers' saved wishlists are kept.`}

            <div className="mt-3">
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={deleteDataOnUninstall}
                  onChange={(e) => setDeleteDataOnUninstall(e.target.checked)}
                  className="mt-0.5"
                />
                <span>Also delete all saved wishlists</span>
              </label>
              <p className="mt-1 ml-5 text-[11px] text-slate-400">
                Shoppers&apos; saved products will be permanently deleted. This cannot be undone.
              </p>
              {deleteDataOnUninstall && (
                <p className="mt-2 text-xs font-medium" style={{ color: DANGER_TEXT }}>
                  This will permanently delete every shopper&apos;s saved wishlist for this store.
                </p>
              )}
            </div>

            {error && <span className="mt-2 block font-medium text-red-600">{error}</span>}
          </>
        }
      />
    </div>
  );
}
