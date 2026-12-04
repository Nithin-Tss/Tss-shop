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

function installStepText(appName, percent) {
  if (percent < 35) return `Setting up ${appName}...`;
  if (percent < 70) return "Adding the heart to your store...";
  return "Almost done...";
}

// A plain Tailwind transition (not the "animate-in" plugin utilities, which this project doesn't
// install - see the green-pill fix above) triggered by a state flip right after mount, so the
// install success check reliably pops in instead of silently not animating.
function SuccessCheckBadge() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <span
      className={`flex h-12 w-12 items-center justify-center rounded-full transition-all duration-300 ${
        shown ? "scale-100 opacity-100" : "scale-50 opacity-0"
      }`}
      style={{ backgroundColor: INSTALLED_PILL_BG }}
    >
      <Icon name="check" className="h-6 w-6" style={{ color: INSTALLED_PILL_DOT }} />
    </span>
  );
}

// The install progress panel on the app detail page (see AdminApps's installState/runInstall).
// Uninstall has no equivalent - it keeps the plain confirm-dialog spinner.
function InstallProgressPanel({ appName, state, onRetry }) {
  if (state.phase === "error") {
    return (
      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-sm font-semibold" style={{ color: DANGER_TEXT }}>
          Couldn't install {appName}
        </p>
        <p className="mt-1 text-sm" style={{ color: DANGER_TEXT }}>
          {state.error}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-lg bg-[#B08D57] px-4 py-2 text-xs font-semibold text-white hover:bg-[#97733E]"
        >
          Try again
        </button>
      </div>
    );
  }

  if (state.phase === "success") {
    return (
      <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-8 text-center">
        <SuccessCheckBadge />
        <p className="text-sm font-semibold text-slate-900">{appName} installed</p>
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
      <p className="text-sm font-semibold text-slate-900">Installing {appName}...</p>
      <div
        className="mt-4 w-full overflow-hidden rounded-full"
        style={{ height: 6, backgroundColor: "#EAECF0" }}
      >
        <div
          style={{
            width: `${state.percent}%`,
            height: 6,
            backgroundColor: "#12B76A",
            borderRadius: 9999,
            transition: "width 300ms linear",
          }}
        />
      </div>
      <p className="mt-2 text-xs text-slate-500">{installStepText(appName, state.percent)}</p>
    </div>
  );
}

// One row of the "Installed apps" / "Recommended apps" panels. Only one row's "..." menu is ever
// open at a time (see AdminApps's openMenuKey state), so menuRef only needs to attach there.
function AppRow({
  app,
  canManage,
  menuOpen,
  menuRef,
  installing,
  onToggleMenu,
  onOpenDetail,
  onInstall,
  onUninstall,
}) {
  const AppIcon = APP_ICONS[app.key];
  return (
    <li
      role="button"
      tabIndex={0}
      onClick={() => onOpenDetail(app.key)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onOpenDetail(app.key);
      }}
      className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50"
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#B08D57]/20 bg-[#B08D57]/10 text-[#8F6B32]">
        {AppIcon && <AppIcon className="h-6 w-6" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">{app.name}</h3>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
            {app.price}
          </span>
        </div>
        <p className="mt-0.5 text-[13px] text-slate-500">{app.tagline}</p>
        {app.installed && (
          <div className="mt-1.5">
            <InstalledPill />
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2" onClick={(e) => e.stopPropagation()}>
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
          <button
            type="button"
            disabled={installing}
            onClick={() => onInstall(app.key)}
            className="rounded-lg bg-[#B08D57] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#97733E] disabled:opacity-60"
          >
            {installing ? "Installing…" : "Install"}
          </button>
        ) : (
          <span className="text-xs text-slate-400">Not installed</span>
        )}
      </div>
    </li>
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
  onToggleMenu,
  onOpenDetail,
  onInstall,
  onUninstall,
}) {
  if (apps.length === 0) return null;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-5 py-5">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      </div>
      <ul className="divide-y divide-slate-100">
        {apps.map((app) => (
          <AppRow
            key={app.key}
            app={app}
            canManage={canManage}
            menuOpen={openMenuKey === app.key}
            menuRef={menuRef}
            installing={installingKey === app.key}
            onToggleMenu={onToggleMenu}
            onOpenDetail={onOpenDetail}
            onInstall={onInstall}
            onUninstall={onUninstall}
          />
        ))}
      </ul>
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
  const [installState, setInstallState] = useState(null); // { key, phase: "progress"|"success"|"error", percent, error }
  const installTimerRef = useRef(null);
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
      if (installTimerRef.current) clearInterval(installTimerRef.current);
    };
  }, []);

  const selected = catalog.find((a) => a.key === selectedKey) || null;

  useEffect(() => {
    if (!selected?.installed) {
      setStats(null);
      return undefined;
    }
    let cancelled = false;
    setStatsLoading(true);
    setStats(null);
    apiGet(`/api/v1/apps/${selected.key}/stats/`).then((res) => {
      if (cancelled) return;
      setStats(res.ok ? res.data : null);
      setStatsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selected?.key, selected?.installed]);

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

  // At least 5s of animation AND a successful API response, whichever takes longer; holds at
  // INSTALL_HOLD_PERCENT until the API returns if it's slower than the animation.
  const INSTALL_DURATION_MS = 5000;
  const INSTALL_HOLD_PERCENT = 90;

  function runInstall(key, appName) {
    setInstallState({ key, phase: "progress", percent: 0, error: "" });

    if (installTimerRef.current) clearInterval(installTimerRef.current);
    const startedAt = Date.now();
    installTimerRef.current = setInterval(() => {
      if (!mountedRef.current) return;
      const timePercent = Math.min(100, ((Date.now() - startedAt) / INSTALL_DURATION_MS) * 100);
      setInstallState((s) => {
        if (!s || s.key !== key || s.phase !== "progress") return s;
        return { ...s, percent: Math.max(s.percent, Math.min(INSTALL_HOLD_PERCENT, timePercent)) };
      });
    }, 60);

    const apiPromise = apiPost(`/api/v1/apps/${key}/install/`, {});
    const timePromise = new Promise((resolve) => setTimeout(resolve, INSTALL_DURATION_MS));

    Promise.all([apiPromise, timePromise]).then(([res]) => {
      console.log(`Install ${key}: API response`, res);

      if (installTimerRef.current) {
        clearInterval(installTimerRef.current);
        installTimerRef.current = null;
      }
      if (!mountedRef.current) return;

      if (!res.ok) {
        console.error(`Install ${key}: failed`, res);
        setInstallState({
          key,
          phase: "error",
          percent: 0,
          error: apiErrorMessage(res, `Couldn't install ${appName}.`),
        });
        return;
      }

      setInstallState({ key, phase: "success", percent: 100, error: "" });
      setTimeout(() => {
        if (!mountedRef.current) return;
        setAppInstalled(key, true, res.data);
        setInstallState(null);
        showToast(`${appName} installed`);
      }, 700);
    });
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

          <div className="mx-auto max-w-3xl p-5">
            {loading ? (
              <p className="px-1 py-8 text-sm text-slate-500">Loading…</p>
            ) : selected ? (
              <section
                className={`rounded-2xl border border-slate-200 bg-white p-6 ${selected.installed ? "" : "max-w-xl"}`}
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#B08D57]/20 bg-[#B08D57]/10 text-[#8F6B32]">
                    {DetailIcon && <DetailIcon className="h-7 w-7" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">{selected.name}</h2>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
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
                  <p className="mt-5 text-sm leading-relaxed text-slate-700">
                    {selected.description}
                  </p>
                )}

                {installState && installState.key === selected.key ? (
                  <InstallProgressPanel
                    appName={selected.name}
                    state={installState}
                    onRetry={() => runInstall(selected.key, selected.name)}
                  />
                ) : selected.installed ? (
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
                  <div className="mt-6 flex items-center gap-3 border-t border-slate-100 pt-5">
                    {canManage ? (
                      <button
                        type="button"
                        onClick={() => openConfirm("install")}
                        className="rounded-lg bg-[#B08D57] px-4 py-2 text-sm font-semibold text-white hover:bg-[#97733E]"
                      >
                        Install
                      </button>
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
                  installingKey={installState?.key}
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
                  installingKey={installState?.key}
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
              ? `Install ${selected?.name} on ${store?.storeName || "your store"}?`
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
