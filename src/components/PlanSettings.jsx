import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Layers,
  MapPin,
  Package,
  Palette,
  ShoppingBag,
  Users,
} from "lucide-react";
import ConfirmationModal from "@/components/ConfirmationModal";
import { apiGet } from "@/lib/api";
import { getActiveStore, storeCan, useSession } from "@/lib/auth";

/*
 * Settings → Plan.
 *
 * Subscription tiers, pricing, and billing dates are frontend demo placeholders
 * because subscription/billing endpoints do not exist on the backend yet.
 * Resource usage counts (products, staff, locations, themes, orders) are read
 * from existing read-only store endpoints where the user has permission.
 */

const PLAN_STATUS_STYLES = {
  Active: {
    bg: "#ECFDF3",
    text: "#067647",
    dot: "#12B76A",
  },
  Trial: {
    bg: "#FEF3C7",
    text: "#92400E",
    dot: "#D97706",
  },
  Expired: {
    bg: "#FEF2F2",
    text: "#B42318",
    dot: "#D92D20",
  },
};

const DEMO_PLANS = [
  {
    key: "free",
    tierRank: 0,
    name: "Free",
    tagline: "Explore store setup and draft storefronts.",
    monthlyPlaceholder: "Price TBD (Demo)",
    yearlyPlaceholder: "Price TBD (Demo)",
    limits: {
      products: 50,
      staff: 1,
      locations: 1,
      themes: 5,
      orders: 100,
    },
    features: [
      "Core product & collection catalog",
      "Starter theme templates",
      "Basic storefront checkout",
      "Single inventory location",
    ],
  },
  {
    key: "starter",
    tierRank: 1,
    name: "Starter",
    tagline: "Essential storefront, team roles, and order workflows for growing shops.",
    monthlyPlaceholder: "Price TBD (Demo)",
    yearlyPlaceholder: "Price TBD (Demo)",
    limits: {
      products: 500,
      staff: 10,
      locations: 5,
      themes: 20,
      orders: 2500,
    },
    features: [
      "Custom storefront domain support",
      "Role-based staff permissions",
      "Multi-location inventory tracking",
      "Discount codes & gift cards",
      "Standard email notifications",
    ],
  },
  {
    key: "professional",
    tierRank: 2,
    name: "Professional",
    tagline: "Expanded catalogs, analytics, and multi-currency storefront capabilities.",
    monthlyPlaceholder: "Price TBD (Demo)",
    yearlyPlaceholder: "Price TBD (Demo)",
    limits: {
      products: 5000,
      staff: 25,
      locations: 15,
      themes: 20,
      orders: 25000,
    },
    features: [
      "Everything in Starter",
      "Multi-currency storefront & FX rules",
      "Advanced reporting & audit log exports",
      "Webhook subscriptions & API keys",
      "Priority email & support workflow",
    ],
  },
  {
    key: "enterprise",
    tierRank: 3,
    name: "Enterprise",
    tagline: "High-volume stores needing custom limits and dedicated operational controls.",
    monthlyPlaceholder: "Custom / TBD",
    yearlyPlaceholder: "Custom / TBD",
    limits: {
      products: null,
      staff: null,
      locations: null,
      themes: null,
      orders: null,
    },
    features: [
      "Everything in Professional",
      "Custom catalog & order volume limits",
      "Dedicated onboarding & SLA options",
      "Custom API rate & webhook agreements",
      "Flexible billing & invoicing terms",
    ],
  },
];

const DEMO_CURRENT_PLAN_KEY = "starter";
const DEMO_CURRENT_STATUS = "Active";

const USAGE_ITEMS = [
  {
    key: "products",
    label: "Products",
    icon: Package,
    permission: "products.view",
  },
  {
    key: "staff",
    label: "Staff accounts",
    icon: Users,
    permission: "members.view",
  },
  {
    key: "locations",
    label: "Store locations",
    icon: MapPin,
    permission: "inventory.view",
  },
  {
    key: "themes",
    label: "Themes",
    icon: Palette,
    permission: "themes.view",
  },
  {
    key: "orders",
    label: "Orders",
    icon: ShoppingBag,
    permission: "orders.view",
  },
];

function extractCount(res, kind) {
  if (!res?.ok || res.data == null) return null;
  if (kind === "products") {
    if (typeof res.data.total === "number") return res.data.total;
    if (typeof res.data.count === "number") return res.data.count;
    if (Array.isArray(res.data.results)) return res.data.results.length;
    if (Array.isArray(res.data)) return res.data.length;
    return null;
  }
  if (kind === "themes") {
    return Array.isArray(res.data.themes) ? res.data.themes.length : null;
  }
  if (Array.isArray(res.data)) return res.data.length;
  if (typeof res.data.count === "number") return res.data.count;
  if (Array.isArray(res.data.results)) return res.data.results.length;
  return null;
}

function StatusBadge({ status }) {
  const tone = PLAN_STATUS_STYLES[status] || PLAN_STATUS_STYLES.Active;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ backgroundColor: tone.bg, color: tone.text }}
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: tone.dot }}
        aria-hidden="true"
      />
      {status}
    </span>
  );
}

function DemoTag({ children = "Demo placeholder" }) {
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
      {children}
    </span>
  );
}

function formatLimit(limit) {
  if (limit === null || limit === undefined) return "Custom";
  return limit.toLocaleString();
}

const EMPTY_COUNTS = {
  products: null,
  staff: null,
  locations: null,
  themes: null,
  orders: null,
};

export default function PlanSettings() {
  const session = useSession();
  const activeStore = getActiveStore(session);
  const storeId = activeStore?.storeId || "";

  const [billingCycle, setBillingCycle] = useState("monthly");
  const [expandedPlans, setExpandedPlans] = useState(() => new Set(["starter"]));
  const [pendingChange, setPendingChange] = useState(null);
  const [changeNotice, setChangeNotice] = useState("");

  const [usageState, setUsageState] = useState({
    storeId: "",
    counts: EMPTY_COUNTS,
    themeMax: null,
  });

  const canProducts = storeCan(activeStore, "products.view");
  const canMembers = storeCan(activeStore, "members.view");
  const canInventory = storeCan(activeStore, "inventory.view");
  const canThemes = storeCan(activeStore, "themes.view");
  const canOrders = storeCan(activeStore, "orders.view");

  useEffect(() => {
    if (!storeId) return undefined;

    let cancelled = false;
    Promise.all([
      canProducts ? apiGet("/api/v1/catalog/products/?page=1&page_size=1") : Promise.resolve(null),
      canMembers ? apiGet("/api/v1/members/") : Promise.resolve(null),
      canInventory ? apiGet("/api/v1/inventory/locations/") : Promise.resolve(null),
      canThemes ? apiGet("/api/v1/themes/library/") : Promise.resolve(null),
      canOrders ? apiGet("/api/v1/orders/") : Promise.resolve(null),
    ]).then(([productsRes, membersRes, locationsRes, themesRes, ordersRes]) => {
      if (cancelled) return;
      setUsageState({
        storeId,
        counts: {
          products: extractCount(productsRes, "products"),
          staff: extractCount(membersRes, "staff"),
          locations: extractCount(locationsRes, "locations"),
          themes: extractCount(themesRes, "themes"),
          orders: extractCount(ordersRes, "orders"),
        },
        themeMax:
          themesRes?.ok && typeof themesRes.data?.max === "number" ? themesRes.data.max : null,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [storeId, canProducts, canMembers, canInventory, canThemes, canOrders]);

  const usageLoading = Boolean(storeId) && usageState.storeId !== storeId;
  const usageCounts = usageState.storeId === storeId ? usageState.counts : EMPTY_COUNTS;
  const themeBackendMax = usageState.storeId === storeId ? usageState.themeMax : null;

  const currentPlan = useMemo(
    () => DEMO_PLANS.find((p) => p.key === DEMO_CURRENT_PLAN_KEY) || DEMO_PLANS[1],
    []
  );

  const toggleFeatures = (planKey) => {
    setExpandedPlans((prev) => {
      const next = new Set(prev);
      if (next.has(planKey)) next.delete(planKey);
      else next.add(planKey);
      return next;
    });
  };

  const handleRequestPlanChange = (plan) => {
    if (plan.key === currentPlan.key) return;
    setChangeNotice("");
    const action = plan.tierRank > currentPlan.tierRank ? "Upgrade" : "Downgrade";
    setPendingChange({ plan, action });
  };

  const handleConfirmPreviewChange = () => {
    if (!pendingChange) return;
    const { plan, action } = pendingChange;
    setPendingChange(null);
    setChangeNotice(
      `Subscription ${action.toLowerCase()} to ${plan.name} (${billingCycle}) is not connected to a backend billing service yet. Your store's plan has not changed.`
    );
  };

  const cycleLabel = billingCycle === "yearly" ? "Yearly" : "Monthly";
  const currentPriceLabel =
    billingCycle === "yearly" ? currentPlan.yearlyPlaceholder : currentPlan.monthlyPlaceholder;

  return (
    <div className="min-w-0 space-y-5">
      {/* BACKEND NOTICE */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3.5 text-sm text-slate-700"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-medium text-ink">
            Subscription &amp; billing endpoints are not connected yet
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
            Plan tiers, pricing, and billing dates below are clearly marked{" "}
            <strong className="font-semibold">demo placeholders</strong>. Store resource counts are
            loaded live from your active store where your role permits.
          </p>
        </div>
      </div>

      {changeNotice && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {changeNotice}
        </div>
      )}

      {/* A. CURRENT PLAN OVERVIEW */}
      <section
        aria-labelledby="current-plan-heading"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="current-plan-heading" className="text-base font-semibold text-ink">
                Current plan
              </h2>
              <StatusBadge status={DEMO_CURRENT_STATUS} />
              <DemoTag>Demo preview</DemoTag>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {activeStore?.storeName
                ? `Active store: ${activeStore.storeName}`
                : "No active store selected"}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Layers className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span>{currentPlan.name} tier (placeholder)</span>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <p className="text-sm text-slate-600">{currentPlan.tagline}</p>

          <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs font-medium text-slate-500">Plan name</dt>
              <dd className="mt-1 text-sm font-semibold text-ink" data-testid="current-plan-name">
                {currentPlan.name}{" "}
                <span className="text-xs font-normal text-slate-500">(Demo)</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Billing cycle</dt>
              <dd className="mt-1 text-sm font-semibold text-ink" data-testid="current-plan-cycle">
                {cycleLabel}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Subscription price</dt>
              <dd className="mt-1 text-sm font-semibold text-ink" data-testid="current-plan-price">
                {currentPriceLabel}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Next billing date</dt>
              <dd className="mt-1 text-sm font-medium text-slate-600">
                Not scheduled (API pending)
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* B. USAGE OVERVIEW */}
      <section
        aria-labelledby="usage-overview-heading"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-5">
          <div>
            <h2 id="usage-overview-heading" className="text-base font-semibold text-ink">
              Usage overview
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Current store resource counts compared against demo {currentPlan.name} plan limits.
            </p>
          </div>
          <DemoTag>Limits: demo preview</DemoTag>
        </div>

        <div className="p-5">
          {!storeId ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
              Select a store to view resource usage.
            </p>
          ) : usageLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy="true">
              {USAGE_ITEMS.map((item) => (
                <div
                  key={item.key}
                  className="animate-pulse rounded-xl border border-slate-200 p-4"
                >
                  <div className="h-4 w-32 rounded bg-slate-200" />
                  <div className="mt-3 h-2 w-full rounded-full bg-slate-100" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {USAGE_ITEMS.map((item) => {
                const IconComp = item.icon;
                const used = usageCounts[item.key];
                const limit =
                  item.key === "themes" && themeBackendMax !== null
                    ? themeBackendMax
                    : currentPlan.limits[item.key];
                const isLiveLimit = item.key === "themes" && themeBackendMax !== null;
                const permitted = storeCan(activeStore, item.permission);
                const hasNumeric = typeof used === "number" && typeof limit === "number" && limit > 0;
                const pct = hasNumeric ? Math.min(100, Math.round((used / limit) * 100)) : 0;
                const nearLimit = hasNumeric && pct >= 85;
                const overLimit = hasNumeric && used > limit;

                return (
                  <div
                    key={item.key}
                    className="rounded-xl border border-slate-200 p-4"
                    data-testid={`usage-card-${item.key}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                          <IconComp className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-sm font-medium text-ink">{item.label}</p>
                          <p className="text-xs text-slate-500">
                            {isLiveLimit ? "Live store cap" : "Demo plan limit"}
                          </p>
                        </div>
                      </div>
                      <div className="text-right text-sm font-semibold text-ink">
                        {!permitted ? (
                          <span className="text-xs font-normal text-slate-500">
                            No permission / {formatLimit(limit)}
                          </span>
                        ) : typeof used === "number" ? (
                          <span>
                            {used.toLocaleString()} / {formatLimit(limit)}
                          </span>
                        ) : (
                          <span className="text-xs font-normal text-slate-500">
                            Unavailable / {formatLimit(limit)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`${item.label} usage`}
                      aria-valuemin={0}
                      aria-valuemax={limit || 100}
                      aria-valuenow={typeof used === "number" ? used : 0}
                      className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100"
                    >
                      <div
                        className={`h-full rounded-full transition-all ${
                          overLimit
                            ? "bg-red-600"
                            : nearLimit
                              ? "bg-amber-500"
                              : "bg-orange-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* C & D. AVAILABLE PLANS + BILLING CYCLE SELECTOR */}
      <section
        aria-labelledby="available-plans-heading"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="available-plans-heading" className="text-base font-semibold text-ink">
                Available plans
              </h2>
              <DemoTag>Pricing placeholders</DemoTag>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Compare placeholder tiers and preview upgrade or downgrade workflows.
            </p>
          </div>

          {/* D. BILLING CYCLE SELECTOR */}
          <div
            role="group"
            aria-label="Billing cycle"
            className="inline-flex w-fit shrink-0 rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              aria-pressed={billingCycle === "monthly"}
              onClick={() => setBillingCycle("monthly")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                billingCycle === "monthly"
                  ? "bg-white text-ink shadow-xs"
                  : "text-slate-600 hover:text-ink"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              aria-pressed={billingCycle === "yearly"}
              onClick={() => setBillingCycle("yearly")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                billingCycle === "yearly"
                  ? "bg-white text-ink shadow-xs"
                  : "text-slate-600 hover:text-ink"
              }`}
            >
              Yearly
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          {DEMO_PLANS.map((plan) => {
            const isCurrent = plan.key === currentPlan.key;
            const isExpanded = expandedPlans.has(plan.key);
            const actionLabel = isCurrent
              ? "Current plan"
              : plan.tierRank > currentPlan.tierRank
                ? "Upgrade"
                : "Downgrade";
            const priceText =
              billingCycle === "yearly" ? plan.yearlyPlaceholder : plan.monthlyPlaceholder;
            const frequencyText =
              billingCycle === "yearly"
                ? "Billed yearly (annual rate TBD)"
                : "Billed monthly";

            return (
              <article
                key={plan.key}
                data-testid={`plan-card-${plan.key}`}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                  isCurrent
                    ? "border-orange-600 bg-orange-50/20 shadow-xs"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-ink">{plan.name}</h3>
                    {isCurrent && (
                      <span className="rounded-full bg-orange-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        Current
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{plan.tagline}</p>

                  <div className="mt-4 border-y border-slate-100 py-3">
                    <p
                      className="text-lg font-semibold text-ink"
                      data-testid={`plan-price-${plan.key}`}
                    >
                      {priceText}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{frequencyText}</p>
                  </div>

                  {/* USAGE LIMITS */}
                  <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                    <p className="font-semibold text-slate-700">Demo usage limits</p>
                    <div className="flex justify-between gap-2">
                      <span>Products</span>
                      <span className="font-medium text-ink">
                        {formatLimit(plan.limits.products)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Staff accounts</span>
                      <span className="font-medium text-ink">
                        {formatLimit(plan.limits.staff)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Locations</span>
                      <span className="font-medium text-ink">
                        {formatLimit(plan.limits.locations)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Themes</span>
                      <span className="font-medium text-ink">
                        {formatLimit(plan.limits.themes)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Orders / cycle</span>
                      <span className="font-medium text-ink">
                        {formatLimit(plan.limits.orders)}
                      </span>
                    </div>
                  </div>

                  {/* EXPAND / COLLAPSE FEATURES */}
                  <div className="mt-4">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleFeatures(plan.key)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <span>{isExpanded ? "Hide features" : "Show features"}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      )}
                    </button>

                    {isExpanded && (
                      <ul
                        className="mt-3 space-y-2 text-xs text-slate-600"
                        data-testid={`plan-features-${plan.key}`}
                      >
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600"
                              aria-hidden="true"
                            />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="mt-5 pt-2">
                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() => handleRequestPlanChange(plan)}
                    className={`w-full rounded-lg px-4 py-2 text-sm font-semibold transition ${
                      isCurrent
                        ? "cursor-default border border-slate-200 bg-slate-100 text-slate-500"
                        : plan.tierRank > currentPlan.tierRank
                          ? "bg-orange-600 text-white hover:bg-orange-600/90"
                          : "border border-slate-300 bg-white text-ink hover:bg-slate-50"
                    }`}
                  >
                    {actionLabel}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <ConfirmationModal
        isOpen={Boolean(pendingChange)}
        onClose={() => setPendingChange(null)}
        onConfirm={handleConfirmPreviewChange}
        isDestructive={false}
        title={
          pendingChange
            ? `${pendingChange.action} to ${pendingChange.plan.name}?`
            : "Change plan?"
        }
        message={
          pendingChange
            ? `You selected the ${pendingChange.plan.name} plan (${cycleLabel}). Subscription changes and billing are not connected to a backend yet, so confirming will only preview this notice and will not charge or change your store's plan.`
            : ""
        }
        confirmText="Acknowledge preview"
        cancelText="Cancel"
      />
    </div>
  );
}
