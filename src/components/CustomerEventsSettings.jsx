import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart2,
  CheckCircle2,
  ExternalLink,
  Eye,
  Info,
  Lock,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Webhook,
  X,
} from "lucide-react";
import { apiGet } from "@/lib/api";
import { getActiveStore, storeCan, useSession } from "@/lib/auth";

const GOLD_ACCENT = "#B08D57";
const GOLD_TEXT = "#8F6B32";
const GOLD_SOFT_BG = "#FBF4E8";
const GOLD_BORDER = "rgba(176, 141, 87, 0.35)";

function formatTimestamp(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function normalizeWebhookEndpoints(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

function normalizeWebhookEventTypes(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.events)) return payload.events;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

function buildIntegrationRows({
  storeData,
  liveData,
  webhookEndpoints,
  webhookEventTypes,
  canViewReports,
  canManageSettings,
  canManageWebhooks,
}) {
  const rows = [];

  const cookieBannerEnabled = Boolean(storeData?.cookieBanner);
  const networkIntelligenceEnabled = Boolean(storeData?.networkIntelligence);
  const dataSharingOptOutEnabled = Boolean(storeData?.dataSharingOptOut);
  const hasLiveData = Boolean(liveData);

  rows.push({
    id: "storefront-beacon",
    name: "Storefront Event Tracking",
    subtitle: "Built-in visitor pageview and social link click tracking",
    kind: "Built-in tracking",
    statusLabel: hasLiveData ? "Active" : canViewReports ? "Available" : "Restricted",
    statusTone: hasLiveData ? "active" : canViewReports ? "neutral" : "muted",
    eventTypes: ["pageview", "social_click"],
    lastActivity: liveData?.refreshed_at || null,
    summary: hasLiveData
      ? `${liveData.visitors_now ?? 0} active visitors · ${liveData.total_sessions ?? 0} sessions today · ${liveData.total_orders ?? 0} orders today`
      : canViewReports
        ? "Live storefront tracking is handled via storefront beacon collection."
        : "Requires reports.view permission to read live session activity.",
    configuration: [
      { label: "Tracking endpoint", value: "POST /api/v1/storefront/<slug>/track/" },
      {
        label: "Network intelligence",
        value: storeData ? (networkIntelligenceEnabled ? "Enabled" : "Disabled") : "Not loaded",
      },
      {
        label: "Cookie consent banner",
        value: storeData ? (cookieBannerEnabled ? "Enabled" : "Disabled") : "Not loaded",
      },
    ],
    permissions: ["reports.view (live stats)", "settings.manage (privacy controls)"],
    primaryActionLabel: canViewReports ? "Open Live View" : null,
    primaryActionType: "live-view",
    configureLabel: canManageSettings ? "Privacy settings" : null,
    configureType: "privacy",
    supportsToggle: false,
  });

  rows.push({
    id: "customer-privacy",
    name: "Customer Privacy & Consent",
    subtitle: "Storefront consent banner, data sharing opt-out, and marketing opt-in rules",
    kind: "Privacy & consent",
    statusLabel: storeData ? (cookieBannerEnabled ? "Banner active" : "Configured") : "Unavailable",
    statusTone: storeData && cookieBannerEnabled ? "active" : "neutral",
    eventTypes: ["cookie_consent", "data_sharing_opt_out", "checkout_marketing_opt_in"],
    lastActivity: null,
    summary: storeData
      ? `Cookie banner: ${cookieBannerEnabled ? "On" : "Off"} · Data opt-out: ${dataSharingOptOutEnabled ? "On" : "Off"} · Network intelligence: ${networkIntelligenceEnabled ? "On" : "Off"}`
      : "Privacy flags unavailable for the active store.",
    configuration: [
      { label: "Cookie banner", value: cookieBannerEnabled ? "Enabled" : "Disabled" },
      { label: "Data sharing opt-out", value: dataSharingOptOutEnabled ? "Enabled" : "Disabled" },
      { label: "Network intelligence", value: networkIntelligenceEnabled ? "Enabled" : "Disabled" },
      {
        label: "Checkout email marketing",
        value: storeData?.checkoutEmailMarketing ? "Enabled" : "Disabled",
      },
      {
        label: "Checkout SMS marketing",
        value: storeData?.checkoutSmsMarketing ? "Enabled" : "Disabled",
      },
    ],
    permissions: ["settings.manage"],
    primaryActionLabel: "Configure",
    primaryActionType: "privacy",
    configureLabel: null,
    configureType: null,
    supportsToggle: false,
  });

  const activeEndpointCount = webhookEndpoints.filter((item) => item?.is_active !== false).length;
  const subscribedTypes = Array.from(
    new Set(
      webhookEndpoints.flatMap((endpoint) =>
        Array.isArray(endpoint?.events) ? endpoint.events : []
      )
    )
  );
  const catalogTypes = webhookEventTypes
    .map((item) => (typeof item === "string" ? item : item?.type || item?.name))
    .filter(Boolean);

  rows.push({
    id: "store-webhooks",
    name: "Store Webhook Events",
    subtitle: "Server-side order, customer, product, payment, and checkout event delivery",
    kind: "Event subscriptions",
    statusLabel: !canManageWebhooks
      ? "Restricted"
      : webhookEndpoints.length > 0
        ? `${activeEndpointCount} active endpoint${activeEndpointCount === 1 ? "" : "s"}`
        : "No endpoints configured",
    statusTone:
      canManageWebhooks && activeEndpointCount > 0
        ? "active"
        : canManageWebhooks
          ? "neutral"
          : "muted",
    eventTypes: subscribedTypes.length > 0 ? subscribedTypes : catalogTypes,
    lastActivity: null,
    summary: !canManageWebhooks
      ? "Requires webhooks.manage permission to view subscribed endpoints."
      : webhookEndpoints.length > 0
        ? `${webhookEndpoints.length} webhook endpoint${webhookEndpoints.length === 1 ? "" : "s"} subscribed across ${subscribedTypes.length || catalogTypes.length} event types.`
        : `${catalogTypes.length || 0} commerce event types supported via Webhooks.`,
    configuration: [
      {
        label: "Configured endpoints",
        value: canManageWebhooks ? String(webhookEndpoints.length) : "Restricted",
      },
      {
        label: "Active endpoints",
        value: canManageWebhooks ? String(activeEndpointCount) : "Restricted",
      },
      {
        label: "Available backend events",
        value: String(catalogTypes.length),
      },
    ],
    permissions: ["webhooks.manage"],
    primaryActionLabel: canManageWebhooks ? "Manage Webhooks" : null,
    primaryActionType: "webhooks",
    configureLabel: null,
    configureType: null,
    supportsToggle: false,
  });

  return rows;
}

function StatusBadge({ label, tone }) {
  const styles =
    tone === "active"
      ? {
          backgroundColor: "#ECFDF5",
          color: "#047857",
          borderColor: "#A7F3D0",
        }
      : tone === "muted"
        ? {
            backgroundColor: "#F3F4F6",
            color: "#6B7280",
            borderColor: "#E5E7EB",
          }
        : {
            backgroundColor: GOLD_SOFT_BG,
            color: GOLD_TEXT,
            borderColor: GOLD_BORDER,
          };

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
      style={styles}
    >
      {tone === "active" && <CheckCircle2 size={11} />}
      {tone === "muted" && <Lock size={11} />}
      {label}
    </span>
  );
}

function EventIntegrationDetailsModal({ integration, onClose, onNavigateAction }) {
  if (!integration) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-event-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#EAECEF] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#EAECEF] px-5 py-4">
          <div className="flex items-start gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
              style={{ backgroundColor: GOLD_SOFT_BG, borderColor: GOLD_BORDER }}
            >
              <Activity size={18} style={{ color: GOLD_TEXT }} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="customer-event-modal-title"
                  className="text-[15px] font-semibold text-gray-900"
                >
                  {integration.name}
                </h3>
                <StatusBadge label={integration.statusLabel} tone={integration.statusTone} />
              </div>
              <p className="mt-0.5 text-[12px] text-gray-500">{integration.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
            aria-label="Close integration details"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4 text-[13px]">
          <div className="rounded-xl border border-[#EAECEF] bg-[#FAFAFB] p-3 text-[12px] text-gray-600">
            {integration.summary}
          </div>

          <div>
            <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
              Supported Event Types
            </h4>
            {integration.eventTypes.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {integration.eventTypes.map((evt) => (
                  <span
                    key={evt}
                    className="rounded-md border border-[#EAECEF] bg-gray-50 px-2 py-0.5 font-mono text-[11px] text-gray-700"
                  >
                    {evt}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-gray-500">No event types reported.</p>
            )}
          </div>

          <div>
            <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
              Tracking Configuration
            </h4>
            <div className="divide-y divide-[#EAECEF] rounded-xl border border-[#EAECEF]">
              {integration.configuration.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-[12px]"
                >
                  <span className="text-gray-500">{item.label}</span>
                  <span className="font-medium text-gray-900">{item.value}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 px-3 py-2 text-[12px]">
                <span className="text-gray-500">Last activity</span>
                <span className="font-medium text-gray-900">
                  {formatTimestamp(integration.lastActivity)}
                </span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-1.5 text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
              Required Permissions
            </h4>
            <p className="font-mono text-[12px] text-gray-600">
              {integration.permissions.join(" · ")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#EAECEF] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
          >
            Close
          </button>
          {integration.primaryActionLabel && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateAction(integration.primaryActionType);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12px] font-medium text-white transition hover:opacity-90"
              style={{ backgroundColor: GOLD_ACCENT }}
            >
              <span>{integration.primaryActionLabel}</span>
              <ExternalLink size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CustomerEventsSettings({ onOpenSection }) {
  const navigate = useNavigate();
  const { session } = useSession();
  const activeStore = getActiveStore(session);
  const storeId = activeStore?.id ?? null;

  const canManageSettings = storeCan(activeStore, "settings.manage");
  const canViewReports = storeCan(activeStore, "reports.view");
  const canManageWebhooks = storeCan(activeStore, "webhooks.manage");

  const [state, setState] = useState({
    storeId: null,
    refreshNonce: 0,
    storeData: null,
    liveData: null,
    webhookEndpoints: [],
    webhookEventTypes: [],
    error: "",
  });
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [selectedIntegration, setSelectedIntegration] = useState(null);

  useEffect(() => {
    if (!storeId) return undefined;

    let cancelled = false;

    async function loadCustomerEventsContext() {
      try {
        const requests = [
          apiGet(`/api/v1/stores/${storeId}/`),
          canViewReports ? apiGet("/api/v1/reports/live/") : Promise.resolve(null),
          canManageWebhooks ? apiGet("/api/v1/webhooks/endpoints/") : Promise.resolve(null),
          canManageWebhooks ? apiGet("/api/v1/webhooks/endpoints/events/") : Promise.resolve(null),
        ];

        const [storeRes, liveRes, endpointsRes, eventsRes] = await Promise.allSettled(requests);
        if (cancelled) return;

        const nextStoreData = storeRes.status === "fulfilled" ? storeRes.value : null;
        const nextLiveData = liveRes.status === "fulfilled" ? liveRes.value : null;
        const nextEndpoints =
          endpointsRes.status === "fulfilled" && endpointsRes.value
            ? normalizeWebhookEndpoints(endpointsRes.value)
            : [];
        const nextEventTypes =
          eventsRes.status === "fulfilled" && eventsRes.value
            ? normalizeWebhookEventTypes(eventsRes.value)
            : [];

        const primaryFailed = storeRes.status === "rejected";
        setState({
          storeId,
          refreshNonce,
          storeData: nextStoreData,
          liveData: nextLiveData,
          webhookEndpoints: nextEndpoints,
          webhookEventTypes: nextEventTypes,
          error: primaryFailed
            ? storeRes.reason?.message || "Failed to load customer event tracking details."
            : "",
        });
      } catch (err) {
        if (cancelled) return;
        setState({
          storeId,
          refreshNonce,
          storeData: null,
          liveData: null,
          webhookEndpoints: [],
          webhookEventTypes: [],
          error: err?.message || "Failed to load customer event tracking details.",
        });
      }
    }

    loadCustomerEventsContext();
    return () => {
      cancelled = true;
    };
  }, [storeId, refreshNonce, canViewReports, canManageWebhooks]);

  const loading =
    Boolean(storeId) && (state.storeId !== storeId || state.refreshNonce !== refreshNonce);
  const error = state.storeId === storeId ? state.error : "";
  const storeData = state.storeId === storeId ? state.storeData : null;
  const liveData = state.storeId === storeId ? state.liveData : null;
  const webhookEndpoints = state.storeId === storeId ? state.webhookEndpoints : [];
  const webhookEventTypes = state.storeId === storeId ? state.webhookEventTypes : [];

  const integrations = storeId
    ? buildIntegrationRows({
        storeData,
        liveData,
        webhookEndpoints,
        webhookEventTypes,
        canViewReports,
        canManageSettings,
        canManageWebhooks,
      })
    : [];

  const handleActionNavigate = (actionType) => {
    if (actionType === "privacy") {
      onOpenSection?.("Customer privacy");
      return;
    }
    if (actionType === "live-view") {
      navigate("/admin/online-store/analytics/live");
      return;
    }
    if (actionType === "webhooks") {
      navigate("/admin/online-store/webhooks", {
        state: { fromSection: "Customer events" },
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAECEF] pb-4">
        <div className="flex items-start gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
            style={{ backgroundColor: GOLD_SOFT_BG, borderColor: GOLD_BORDER }}
          >
            <Activity size={20} style={{ color: GOLD_TEXT }} />
          </div>
          <div>
            <h2 className="text-[18px] font-semibold tracking-tight text-gray-900">
              Customer events
            </h2>
            <p className="mt-0.5 text-[13px] text-gray-500">
              Manage customer event tracking and integrations.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRefreshNonce((prev) => prev + 1)}
            disabled={loading || !storeId}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSection?.("General")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
          >
            <ArrowLeft size={14} />
            <span>Back to General</span>
          </button>
        </div>
      </div>

      {!storeId && (
        <div className="rounded-2xl border border-[#EAECEF] bg-white p-8 text-center">
          <p className="text-[14px] font-medium text-gray-800">No active store selected</p>
          <p className="mt-1 text-[12px] text-gray-500">
            Select an active store to inspect customer event tracking and integrations.
          </p>
        </div>
      )}

      {storeId && error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {storeId && (
        <>
          {/* Custom Pixels & Third-Party Customer Events Card (Empty State when unsupported/none configured) */}
          <div className="rounded-2xl border border-[#EAECEF] bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECEF] px-5 py-4">
              <div>
                <h3 className="text-[14px] font-semibold text-gray-900">
                  Custom pixels &amp; third-party integrations
                </h3>
                <p className="mt-0.5 text-[12px] text-gray-500">
                  Client-side marketing pixels and external customer-event sandboxes
                </p>
              </div>

              <button
                type="button"
                disabled
                title="Custom pixel creation is not supported by the current backend API."
                className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-100 px-3.5 py-2 text-[12px] font-medium text-gray-400"
              >
                <Plus size={14} />
                <span>Add custom pixel</span>
              </button>
            </div>

            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <div
                className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border"
                style={{ backgroundColor: GOLD_SOFT_BG, borderColor: GOLD_BORDER }}
              >
                <Activity size={22} style={{ color: GOLD_TEXT }} />
              </div>
              <h4 className="text-[15px] font-semibold text-gray-900">
                No customer events configured
              </h4>
              <p className="mt-1 max-w-md text-[13px] leading-relaxed text-gray-500">
                No custom pixels or third-party tracking integrations are configured for this store.
                Custom pixel management requires backend pixel APIs, while built-in storefront
                analytics, privacy controls, and webhook event subscriptions are available below.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {canManageSettings && (
                  <button
                    type="button"
                    onClick={() => handleActionNavigate("privacy")}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12px] font-medium text-white transition hover:opacity-90"
                    style={{ backgroundColor: GOLD_ACCENT }}
                  >
                    <ShieldCheck size={14} />
                    <span>Configure privacy &amp; consent</span>
                  </button>
                )}

                {canManageWebhooks && (
                  <button
                    type="button"
                    onClick={() => handleActionNavigate("webhooks")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
                  >
                    <Webhook size={14} />
                    <span>Manage Webhooks</span>
                  </button>
                )}

                {canViewReports && (
                  <button
                    type="button"
                    onClick={() => handleActionNavigate("live-view")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
                  >
                    <BarChart2 size={14} />
                    <span>Open Live View</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Real Available Storefront Tracking, Privacy & Webhook Event Capabilities */}
          <div className="rounded-2xl border border-[#EAECEF] bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAECEF] px-5 py-4">
              <div>
                <h3 className="text-[14px] font-semibold text-gray-900">
                  Available event tracking &amp; integrations
                </h3>
                <p className="mt-0.5 text-[12px] text-gray-500">
                  Live tracking capabilities connected to your store backend and permissions
                </p>
              </div>
              {loading && <span className="text-[12px] text-gray-500">Refreshing store data…</span>}
            </div>

            {loading && !storeData ? (
              <div className="space-y-3 p-5">
                {[1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="h-16 animate-pulse rounded-xl border border-[#EAECEF] bg-gray-50"
                  />
                ))}
              </div>
            ) : (
              <div className="divide-y divide-[#EAECEF]">
                {integrations.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-medium text-gray-900">{item.name}</span>
                        <StatusBadge label={item.statusLabel} tone={item.statusTone} />
                        <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">
                          {item.kind}
                        </span>
                      </div>
                      <p className="text-[12px] text-gray-500">{item.summary}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {item.eventTypes.slice(0, 5).map((evt) => (
                          <span
                            key={evt}
                            className="rounded border border-[#EAECEF] bg-[#FAFAFB] px-1.5 py-0.5 font-mono text-[10px] text-gray-600"
                          >
                            {evt}
                          </span>
                        ))}
                        {item.eventTypes.length > 5 && (
                          <span className="text-[11px] text-gray-500">
                            +{item.eventTypes.length - 5} more
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedIntegration(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
                      >
                        <Eye size={13} />
                        <span>View details</span>
                      </button>

                      {item.primaryActionLabel && (
                        <button
                          type="button"
                          onClick={() => handleActionNavigate(item.primaryActionType)}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition hover:opacity-90"
                          style={{
                            borderColor: GOLD_BORDER,
                            backgroundColor: GOLD_SOFT_BG,
                            color: GOLD_TEXT,
                          }}
                        >
                          <SlidersHorizontal size={13} />
                          <span>{item.primaryActionLabel}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled
                        title="Standalone event integration toggling is not supported for built-in capabilities."
                        className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-[12px] font-medium text-gray-400"
                      >
                        <Power size={13} />
                        <span>Toggle</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-start gap-2.5 border-t border-[#EAECEF] bg-[#FAFAFB] px-5 py-3.5 text-[12px] text-gray-600">
              <Info size={15} className="mt-0.5 shrink-0" style={{ color: GOLD_TEXT }} />
              <span>
                Built-in storefront beacon tracking (<code className="font-mono">pageview</code> and{" "}
                <code className="font-mono">social_click</code>) and backend webhook subscriptions
                run on existing store APIs. Third-party client pixel sandboxes (such as Meta Pixel
                or Google Tag Manager containers) require dedicated backend pixel management
                support.
              </span>
            </div>
          </div>
        </>
      )}

      <EventIntegrationDetailsModal
        integration={selectedIntegration}
        onClose={() => setSelectedIntegration(null)}
        onNavigateAction={handleActionNavigate}
      />
    </div>
  );
}
