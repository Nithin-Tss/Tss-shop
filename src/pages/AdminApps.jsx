import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AdminSidebar, { AdminHeader, PageIcon } from "@/components/AdminSidebar";
import { ProductThumbnail } from "@/components/admin/AdminInventoryProductThumbnail";
import ConfirmationModal from "@/components/ConfirmationModal";
import Icon from "@/components/Icons";
import { apiGet, apiPost, openStorefront } from "@/lib/api";
import { getActiveStore, useCan, useSession } from "@/lib/auth";
import { loadApps, setAppInstalled, useAppsCatalog } from "@/lib/featureFlags";

// green #ECFDF3/#067647/#12B76A and red #D92D20 below are inline styles, not Tailwind classes:
// this project's CSS overrides Tailwind's green/red utilities (see the sidebar wordmark).
// Install progress timeline: move to the hold point, pause there, then finish.
const INSTALL_HOLD_PCT = 65;
const INSTALL_RUN1_MS = 1200;
const INSTALL_HOLD_MS = 3000;
const INSTALL_RUN2_MS = 800;
const INSTALLED_PILL_BG = "#ECFDF3";
const INSTALLED_PILL_TEXT = "#067647";
const INSTALLED_PILL_DOT = "#12B76A";
const DANGER_TEXT = "#D92D20";

function apiErrorMessage(res, fallback) {
  return res.formError || Object.values(res.fieldErrors || {})[0] || fallback;
}

// Per-app copy for the "installed" next-steps panel (see pages/AdminApps.jsx's detail view)
const APP_NEXT_STEPS = {
  wishlist: {
    description: "Shoppers can now save products to their wishlist on your store.",
    customizeLabel: "Customize where the heart appears",
  },
};

// The heart icon used for the Wishlist app's card (same path as the storefront's, see
// apps/themes/starter/snippets/wishlist.liquid)
function HeartIcon({ className = "h-6 w-6" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      className={className}
      aria-hidden="true"
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z" />
    </svg>
  );
}

const APP_ICONS = { wishlist: HeartIcon };

function formatInstallDate(value) {
  if (!value) return null;
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function StatCard({ label, value, helperText }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      {helperText && <p className="mt-1 text-xs text-slate-400">{helperText}</p>}
    </div>
  );
}

function InstalledPill() {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium"
      style={{ backgroundColor: INSTALLED_PILL_BG, color: INSTALLED_PILL_TEXT }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: INSTALLED_PILL_DOT }}
        aria-hidden="true"
      />
      Installed
    </span>
  );
}

// A small inline spinner for a button mid-request (install/uninstall), matching
// ConfirmationModal's loading spinner so both feel like one calm, ordinary UI.
function ButtonSpinner({ className = "h-3.5 w-3.5", color = "currentColor" }) {
  return (
    <span
      className={`inline-block shrink-0 animate-spin rounded-full border-2 border-t-transparent ${className}`}
      style={{ borderColor: color, borderTopColor: "transparent" }}
      aria-hidden="true"
    />
  );
}

// Plain "Installing..." loading text (spinner + label + green bar beside it, no button styling).
function InstallingStatus({ progress, textClass = "text-xs" }) {
  return (
    <div className="flex items-center gap-2.5 py-2.5">
      <ButtonSpinner color="#64748b" />
      <span className={`whitespace-nowrap font-medium text-slate-600 ${textClass}`}>
        Installing...
      </span>
      <InstallBar progress={progress} />
    </div>
  );
}

// Small green progress bar shown beside the "Installing..." text.
function InstallBar({ progress }) {
  if (!progress) return null;
  return (
    <span
      className="block h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-slate-200"
      role="progressbar"
      aria-valuenow={progress.pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span
        className="block h-full rounded-full"
        style={{
          backgroundColor: "#12B76A",
          width: `${progress.pct}%`,
          transition: `width ${progress.ms}ms ease-out`,
        }}
      />
    </span>
  );
}

// One card of the "Installed apps" / "Recommended apps" panels. Only one card's "..." menu is ever
// open at a time (see AdminApps's openMenuKey state), so menuRef only needs to attach there.
function AppRow({
  app,
  canManage,
  menuOpen,
  menuRef,
  installing,
  installProgress,
  installError,
  onToggleMenu,
  onOpenDetail,
  onInstall,
  onUninstall,
}) {
  const AppIcon = APP_ICONS[app.key];
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpenDetail(app.key)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onOpenDetail(app.key);
      }}
      className="cursor-pointer rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md sm:p-6"
    >
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#B08D57]/20 bg-[#B08D57]/10 text-[#8F6B32]">
          {AppIcon && <AppIcon className="h-6 w-6" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900">{app.name}</h3>
            <span
              className="whitespace-nowrap text-xs font-medium"
              style={{
                backgroundColor: "#FBF4E8",
                color: "#8F6B32",
                border: "1px solid rgba(176,141,87,0.35)",
                borderRadius: 9999,
                padding: "2px 10px",
              }}
            >
              {app.price}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-500">{app.tagline}</p>
          {app.installed && (
            <div className="mt-1.5">
              <InstalledPill />
            </div>
          )}
        </div>
      </div>

      <div className="mt-4" style={{ borderTop: "1px solid rgba(17,24,39,0.08)" }} />

      <p className="mt-4 text-sm leading-relaxed text-slate-500">{app.description}</p>

      <div
        className="mt-4 flex shrink-0 flex-wrap items-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        {app.installed ? (
          <>
            <button
              type="button"
              disabled={installing}
              onClick={() => onOpenDetail(app.key)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Manage
            </button>
            {canManage && (
              <div className="relative" ref={menuOpen ? menuRef : null}>
                <button
                  type="button"
                  disabled={installing}
                  onClick={() => onToggleMenu(app.key)}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={`More actions for ${app.name}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Icon name="more-horizontal" className="h-4 w-4" />
                </button>
                {menuOpen && !installing && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-20 mt-1.5 min-w-36 rounded-xl border border-slate-200 bg-white p-1 text-left shadow-[0_4px_20px_rgba(24,24,27,0.12)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => onUninstall(app.key)}
                      className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Uninstall
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        ) : canManage ? (
          <div className="flex min-w-0 flex-col gap-1.5">
            {installing ? (
              <InstallingStatus progress={installProgress} />
            ) : (
              <button
                type="button"
                onClick={() => onInstall(app.key)}
                onMouseEnter={(e) => {
                  if (!installing) e.currentTarget.style.backgroundColor = "#97733E";
                }}
                onMouseLeave={(e) => {
                  if (!installing) e.currentTarget.style.backgroundColor = "#B08D57";
                }}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-xs font-bold text-white disabled:opacity-60"
                style={{ backgroundColor: "#B08D57", borderRadius: 9999, padding: "10px 28px" }}
              >
                Install
              </button>
            )}
            {installError && !installing && (
              <p className="text-xs font-medium" style={{ color: DANGER_TEXT }}>
                {installError}
              </p>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400">Not installed</span>
        )}
      </div>
    </div>
  );
}

function AppsPanel({
  title,
  subtitle,
  apps,
  canManage,
  openMenuKey,
  menuRef,
  installingKey,
  installProgress,
  installError,
  onToggleMenu,
  onOpenDetail,
  onInstall,
  onUninstall,
}) {
  if (apps.length === 0) return null;
  return (
    <section>
      <div className="px-1">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      </div>
      <div className="mt-3 flex flex-col gap-4">
        {apps.map((app) => (
          <AppRow
            key={app.key}
            app={app}
            canManage={canManage}
            menuOpen={openMenuKey === app.key}
            menuRef={menuRef}
            installing={installingKey === app.key}
            installProgress={installingKey === app.key ? installProgress : null}
            installError={installError?.key === app.key ? installError.message : undefined}
            onToggleMenu={onToggleMenu}
            onOpenDetail={onOpenDetail}
            onInstall={onInstall}
            onUninstall={onUninstall}
          />
        ))}
      </div>
    </section>
  );
}

export default function AdminApps() {
  const session = useSession();
  const store = getActiveStore(session);
  const navigate = useNavigate();
  const canManage = useCan("settings.manage");
  const catalog = useAppsCatalog();

  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // "install" | "uninstall" | null
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toastMsg, setToastMsg] = useState("");
  const [openMenuKey, setOpenMenuKey] = useState(null);
  const menuRef = useRef(null);
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [installingKey, setInstallingKey] = useState(null);
  const [installError, setInstallError] = useState(null); // { key, message } | null
  const [installProgress, setInstallProgress] = useState(null); // { pct, ms } | null
  const mountedRef = useRef(true);
  const [deleteDataOnUninstall, setDeleteDataOnUninstall] = useState(false);

  useEffect(() => {
    loadApps().finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    // Under StrictMode's dev-only mount->unmount->remount cycle, a cleanup-only effect would set
    // this to false on the simulated unmount and never set it back true - resetting it here on
    // every (re)mount is what makes the guard below correct once the real component is running.
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const selected = catalog.find((a) => a.key === selectedKey) || null;

  // Clear stale stats and flag loading as soon as the selection changes, during render rather
  // than in an effect, so there is no flash of the previous app's stats while the fetch effect
  // below catches up.
  const fetchKey = selected?.installed ? selected.key : null;
  const fetchKeyRef = useRef(fetchKey);
  if (fetchKeyRef.current !== fetchKey) {
    fetchKeyRef.current = fetchKey;
    setStats(null);
    setStatsLoading(!!fetchKey);
  }

  useEffect(() => {
    if (!fetchKey) return undefined;
    let cancelled = false;
    apiGet(`/api/v1/apps/${fetchKey}/stats/`).then((res) => {
      if (cancelled) return;
      setStats(res.ok ? res.data : null);
      setStatsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchKey]);

  useEffect(() => {
    if (!openMenuKey) return undefined;
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenMenuKey(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [openMenuKey]);

  function showToast(msg) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3500);
  }

  function openConfirm(action) {
    setError("");
    setDeleteDataOnUninstall(false);
    setConfirmAction(action);
  }

  function closeConfirm() {
    if (busy) return;
    setConfirmAction(null);
    setError("");
  }

  async function runInstall(key, appName) {
    setInstallError(null);
    setInstallingKey(key);
    setInstallProgress({ pct: 0, ms: 0 });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // Fake-but-realistic progress: run to the hold point, pause, then finish.
    const animate = (async () => {
      await wait(50);
      if (!mountedRef.current) return;
      setInstallProgress({ pct: INSTALL_HOLD_PCT, ms: INSTALL_RUN1_MS });
      await wait(INSTALL_RUN1_MS + INSTALL_HOLD_MS);
      if (!mountedRef.current) return;
      setInstallProgress({ pct: 100, ms: INSTALL_RUN2_MS });
      await wait(INSTALL_RUN2_MS);
    })();

    const [res] = await Promise.all([apiPost(`/api/v1/apps/${key}/install/`, {}), animate]);
    if (!mountedRef.current) return;
    setInstallProgress(null);
    setInstallingKey(null);

    if (!res.ok) {
      setInstallError({ key, message: apiErrorMessage(res, `Couldn't install ${appName}.`) });
      return;
    }

    setAppInstalled(key, true, res.data);
    showToast(`${appName} installed`);
  }

  async function confirm() {
    if (!selected || !confirmAction) return;
    if (confirmAction === "install") {
      setConfirmAction(null);
      setError("");
      runInstall(selected.key, selected.name);
      return;
    }
    setBusy(true);
    setError("");
    const res = await apiPost(`/api/v1/apps/${selected.key}/uninstall/`, {
      delete_data: deleteDataOnUninstall,
    });
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(res, `Couldn't uninstall ${selected.name}.`));
      return;
    }
    setAppInstalled(selected.key, false, res.data);
    setConfirmAction(null);
    showToast(
      deleteDataOnUninstall
        ? `${selected.name} uninstalled and saved wishlists deleted`
        : `${selected.name} uninstalled`
    );
  }

  const DetailIcon = selected ? APP_ICONS[selected.key] : null;
  const nextSteps = selected ? APP_NEXT_STEPS[selected.key] : null;

  const installedApps = catalog.filter((a) => a.installed);
  const recommendedApps = catalog.filter((a) => !a.installed);

  function toggleMenu(key) {
    setOpenMenuKey((k) => (k === key ? null : key));
  }

  function openDetail(key) {
    setOpenMenuKey(null);
    setSelectedKey(key);
  }

  function startInstall(key) {
    setSelectedKey(key);
    openConfirm("install");
  }

  function startUninstall(key) {
    setOpenMenuKey(null);
    setSelectedKey(key);
    openConfirm("uninstall");
  }

  return (
    <div
      className="min-h-screen overflow-x-clip bg-slate-100 text-ink"
      style={{ overflowX: "clip" }}
    >
      <AdminHeader />
      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        <AdminSidebar />
        <main className="min-w-0 max-w-full flex-1 admin-help-pad">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-100 px-4 py-5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <PageIcon name="apps" />
              {selected ? (
                <h1 className="text-xl font-semibold">
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    className="text-slate-400 underline-offset-2 hover:underline"
                  >
                    Apps
                  </button>{" "}
                  / {selected.name}
                </h1>
              ) : (
                <h1 className="text-xl font-semibold">Apps</h1>
              )}
            </div>
          </header>

          <div className="max-w-3xl px-4 py-5 sm:px-6">
            {loading ? (
              <p className="px-1 py-8 text-sm text-slate-500">Loading…</p>
            ) : selected ? (
              <section
                className="w-full rounded-2xl border border-slate-200 bg-white p-6"
                style={{ maxWidth: selected.installed ? undefined : 520 }}
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#B08D57]/20 bg-[#B08D57]/10 text-[#8F6B32]">
                    {DetailIcon && <DetailIcon className="h-7 w-7" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">{selected.name}</h2>
                      <span
                        className="whitespace-nowrap text-xs font-medium"
                        style={{
                          backgroundColor: "#FBF4E8",
                          color: "#8F6B32",
                          border: "1px solid rgba(176,141,87,0.35)",
                          borderRadius: 9999,
                          padding: "2px 10px",
                        }}
                      >
                        {selected.price}
                      </span>
                      {selected.installed && <InstalledPill />}
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {selected.installed && formatInstallDate(selected.installedAt)
                        ? `Installed on ${formatInstallDate(selected.installedAt)}`
                        : selected.tagline}
                    </p>
                  </div>
                </div>

                {!selected.installed && (
                  <>
                    <div className="mt-5" style={{ borderTop: "1px solid rgba(17,24,39,0.08)" }} />
                    <p className="mt-5 text-sm leading-relaxed text-slate-700">
                      {selected.description}
                    </p>
                  </>
                )}

                {selected.installed ? (
                  <>
                    <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <StatCard
                        label="Total saves"
                        value={statsLoading ? "…" : (stats?.savedItems ?? 0)}
                        helperText="Times shoppers tapped the heart"
                      />
                      <StatCard
                        label="Shoppers"
                        value={statsLoading ? "…" : (stats?.shoppersUsingWishlist ?? 0)}
                        helperText="Shoppers with at least one saved product"
                      />
                      <StatCard
                        label="Unique products"
                        value={statsLoading ? "…" : (stats?.productsSaved ?? 0)}
                        helperText="Different products saved"
                      />
                    </div>

                    <div className="mt-6">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Top wishlisted products
                      </h3>
                      {statsLoading ? (
                        <p className="mt-3 text-sm text-slate-500">Loading…</p>
                      ) : stats?.topProducts?.length ? (
                        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
                          {stats.topProducts.map((p) => (
                            <li key={p.productId}>
                              <Link
                                to={`/admin/online-store/products/${p.productId}`}
                                className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50"
                              >
                                <ProductThumbnail item={{ image_url: p.image, title: p.title }} />
                                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                                  {p.title}
                                </span>
                                <span className="shrink-0 text-xs text-slate-500">
                                  {p.shoppers} shopper{p.shoppers === 1 ? "" : "s"}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 text-sm text-slate-500">No products saved yet.</p>
                      )}
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-5">
                      <button
                        type="button"
                        onClick={() => navigate("/admin/online-store/customize")}
                        className="rounded-lg bg-[#B08D57] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#97733E]"
                      >
                        {nextSteps?.customizeLabel || "Customize"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openStorefront("/")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        View your store
                        <Icon name="external-link" className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {canManage ? (
                      <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
                        <button
                          type="button"
                          onClick={() => openConfirm("uninstall")}
                          className="text-xs font-medium hover:underline"
                          style={{ color: DANGER_TEXT }}
                        >
                          Uninstall {selected.name}
                        </button>
                      </div>
                    ) : (
                      <p className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">
                        Ask someone with store settings access to uninstall this app.
                      </p>
                    )}
                  </>
                ) : (
                  <div className="mt-6 border-t border-slate-100 pt-5">
                    {canManage ? (
                      <div className="flex flex-col items-start gap-2">
                        {installingKey === selected.key ? (
                          <InstallingStatus progress={installProgress} textClass="text-sm" />
                        ) : (
                          <button
                            type="button"
                            onClick={() => openConfirm("install")}
                            onMouseEnter={(e) => {
                              if (installingKey !== selected.key)
                                e.currentTarget.style.backgroundColor = "#97733E";
                            }}
                            onMouseLeave={(e) => {
                              if (installingKey !== selected.key)
                                e.currentTarget.style.backgroundColor = "#B08D57";
                            }}
                            className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-bold text-white disabled:opacity-60"
                            style={{
                              backgroundColor: "#B08D57",
                              borderRadius: 9999,
                              padding: "10px 28px",
                            }}
                          >
                            Install
                          </button>
                        )}
                        {installError?.key === selected.key && installingKey !== selected.key && (
                          <p className="text-xs font-medium" style={{ color: DANGER_TEXT }}>
                            {installError.message}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Ask someone with store settings access to install this app.
                      </p>
                    )}
                  </div>
                )}
              </section>
            ) : (
              <div className="flex flex-col gap-6">
                <AppsPanel
                  title="Installed apps"
                  subtitle="Manage the apps you've installed in your store."
                  apps={installedApps}
                  canManage={canManage}
                  openMenuKey={openMenuKey}
                  menuRef={menuRef}
                  installingKey={installingKey}
                  installProgress={installProgress}
                  installError={installError}
                  onToggleMenu={toggleMenu}
                  onOpenDetail={openDetail}
                  onInstall={startInstall}
                  onUninstall={startUninstall}
                />
                <AppsPanel
                  title="Recommended apps"
                  subtitle="Free apps you can add to your store."
                  apps={recommendedApps}
                  canManage={canManage}
                  openMenuKey={openMenuKey}
                  menuRef={menuRef}
                  installingKey={installingKey}
                  installProgress={installProgress}
                  installError={installError}
                  onToggleMenu={toggleMenu}
                  onOpenDetail={openDetail}
                  onInstall={startInstall}
                  onUninstall={startUninstall}
                />
              </div>
            )}
          </div>
        </main>
      </div>

      <ConfirmationModal
        isOpen={Boolean(confirmAction && selected)}
        onClose={closeConfirm}
        onConfirm={confirm}
        isLoading={busy}
        loadingText={confirmAction === "install" ? "Installing..." : "Uninstalling..."}
        isDestructive={confirmAction === "uninstall" && deleteDataOnUninstall}
        confirmStyle={
          confirmAction === "uninstall" && deleteDataOnUninstall
            ? { backgroundColor: DANGER_TEXT }
            : undefined
        }
        pillButtons={confirmAction === "install"}
        icon={
          confirmAction === "install" && DetailIcon ? (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#B08D57]/20 bg-[#B08D57]/10 text-[#8F6B32]">
              <DetailIcon className="h-5 w-5" />
            </div>
          ) : undefined
        }
        title={
          confirmAction === "install"
            ? `Install ${selected?.name}?`
            : `Uninstall ${selected?.name}?`
        }
        confirmText={
          confirmAction === "install"
            ? "Install"
            : deleteDataOnUninstall
              ? "Uninstall and delete"
              : "Uninstall"
        }
        message={
          <>
            {confirmAction === "install"
              ? `This adds a heart to product cards and the product page, a wishlist icon in the header, and a wishlist page on ${store?.storeName || "your store"}.`
              : deleteDataOnUninstall
                ? `Uninstall ${selected?.name}?`
                : `Uninstall ${selected?.name}? Shoppers' saved wishlists are kept.`}

            {confirmAction === "uninstall" && (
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
                  Shoppers' saved products will be permanently deleted. This cannot be undone.
                </p>
                {deleteDataOnUninstall && (
                  <p className="mt-2 text-xs font-medium" style={{ color: DANGER_TEXT }}>
                    This will permanently delete every shopper's saved wishlist for this store.
                  </p>
                )}
              </div>
            )}

            {error && <span className="mt-2 block font-medium text-red-600">{error}</span>}
          </>
        }
      />

      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm text-white shadow-xl animate-in slide-in-from-bottom duration-200">
          <Icon name="check" className="h-3.5 w-3.5" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
