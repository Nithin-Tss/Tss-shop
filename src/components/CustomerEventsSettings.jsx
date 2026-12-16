import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  Info,
  Lock,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  User,
  X,
  XCircle,
} from "lucide-react";
import { apiGet } from "@/lib/api";
import { getActiveStore, storeCan, useSession } from "@/lib/auth";
import ConfirmationModal from "@/components/ConfirmationModal";
import {
  buildPreviewCustomerEvents,
  DEFAULT_CUSTOMER_INTEGRATIONS,
  loadStoreIntegrations,
  saveStoreIntegrations,
} from "@/components/customerEventsConfig";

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
      : tone === "error"
        ? {
            backgroundColor: "#FEF2F2",
            color: "#B91C1C",
            borderColor: "#FECACA",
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
      {tone === "error" && <XCircle size={11} />}
      {tone === "muted" && <Lock size={11} />}
      {label}
    </span>
  );
}

function getIntegrationStatusMeta(integration) {
  if (integration.enabled && integration.configured) {
    return { label: "Connected", tone: "active" };
  }
  if (integration.enabled) {
    return { label: "Enabled", tone: "active" };
  }
  if (integration.configured) {
    return { label: "Disabled", tone: "muted" };
  }
  return { label: "Not configured", tone: "neutral" };
}

function getEventStatusTone(status) {
  if (status === "Delivered") return "active";
  if (status === "Failed") return "error";
  return "neutral";
}

function isSameDay(isoTimestamp, now) {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function IntegrationConfigModal({ integration, onClose, onSave }) {
  const [trackingId, setTrackingId] = useState(() => integration?.trackingId || "");
  const [notes, setNotes] = useState(() => integration?.notes || "");
  const [enabled, setEnabled] = useState(() => Boolean(integration?.enabled));
  const [validationError, setValidationError] = useState("");

  if (!integration) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = trackingId.trim();
    if (!trimmed) {
      setValidationError(`${integration.fieldLabel || "Tracking ID"} is required.`);
      return;
    }
    onSave({
      ...integration,
      trackingId: trimmed,
      notes: notes.trim(),
      configured: true,
      enabled,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="integration-config-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#EAECEF] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#EAECEF] px-5 py-4">
          <div className="flex items-start gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
              style={{ backgroundColor: GOLD_SOFT_BG, borderColor: GOLD_BORDER }}
            >
              <Settings size={18} style={{ color: GOLD_TEXT }} />
            </div>
            <div>
              <h3
                id="integration-config-modal-title"
                className="text-[15px] font-semibold text-gray-900"
              >
                {integration.configured ? `Edit ${integration.name}` : `Configure ${integration.name}`}
              </h3>
              <p className="mt-0.5 text-[12px] text-gray-500">{integration.description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
            aria-label="Close integration configuration"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4 text-[13px]">
          <div>
            <label
              htmlFor="integration-tracking-id"
              className="mb-1.5 block text-[12px] font-medium text-gray-700"
            >
              {integration.fieldLabel || "Tracking ID"}
            </label>
            <input
              id="integration-tracking-id"
              type="text"
              value={trackingId}
              onChange={(e) => {
                setTrackingId(e.target.value);
                if (validationError) setValidationError("");
              }}
              placeholder={integration.fieldPlaceholder || "Enter identifier"}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-[13px] text-gray-900 outline-none transition focus:border-[#B08D57]"
            />
            {validationError && (
              <p className="mt-1 text-[11px] text-red-600">{validationError}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="integration-notes"
              className="mb-1.5 block text-[12px] font-medium text-gray-700"
            >
              Notes (optional)
            </label>
            <input
              id="integration-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Primary storefront container"
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-[13px] text-gray-900 outline-none transition focus:border-[#B08D57]"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#EAECEF] bg-[#FAFAFB] px-3.5 py-2.5">
            <span className="text-[12px] font-medium text-gray-700">
              Enable integration after saving
            </span>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#B08D57]"
            />
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-[#EAECEF] pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg px-3.5 py-2 text-[12px] font-medium text-white transition hover:opacity-90"
              style={{ backgroundColor: GOLD_ACCENT }}
            >
              Save configuration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EventActivityDetailsDrawer({ event, onClose }) {
  useEffect(() => {
    if (!event) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [event, onClose]);

  if (!event) return null;

  const propertyEntries = Object.entries(event.properties || {});

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-activity-drawer-title"
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[#EAECEF] bg-white shadow-2xl"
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
                  id="event-activity-drawer-title"
                  className="font-mono text-[15px] font-semibold text-gray-900"
                >
                  {event.eventName}
                </h3>
                <StatusBadge label={event.status} tone={getEventStatusTone(event.status)} />
              </div>
              <p className="mt-0.5 font-mono text-[12px] text-gray-500">{event.id}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
            aria-label="Close event details"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-[13px]">
          {event.isPreview && (
            <div className="flex items-start gap-2 rounded-xl border border-[#EAECEF] bg-[#FAFAFB] px-3 py-2.5 text-[12px] text-gray-600">
              <Info size={14} className="mt-0.5 shrink-0" style={{ color: GOLD_TEXT }} />
              <span>UI Preview event sample. Live event payload inspection requires backend event logs.</span>
            </div>
          )}

          <div>
            <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
              Event Summary
            </h4>
            <div className="divide-y divide-[#EAECEF] rounded-xl border border-[#EAECEF]">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]">
                <span className="text-gray-500">Event name</span>
                <span className="font-mono font-medium text-gray-900">{event.eventName}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]">
                <span className="text-gray-500">Event ID</span>
                <span className="font-mono font-medium text-gray-900">{event.id}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]">
                <span className="text-gray-500">Event timestamp</span>
                <span className="font-medium text-gray-900">{formatTimestamp(event.timestamp)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]">
                <span className="text-gray-500">Event source</span>
                <span className="font-medium text-gray-900">{event.source}</span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
              Customer Information
            </h4>
            <div className="divide-y divide-[#EAECEF] rounded-xl border border-[#EAECEF]">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]">
                <span className="text-gray-500">Name</span>
                <span className="font-medium text-gray-900">{event.customer?.name || "Guest Visitor"}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]">
                <span className="text-gray-500">Email</span>
                <span className="font-medium text-gray-900">{event.customer?.email || "—"}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]">
                <span className="text-gray-500">Customer ID</span>
                <span className="font-mono font-medium text-gray-900">{event.customer?.id || "—"}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]">
                <span className="text-gray-500">Customer type</span>
                <span className="font-medium text-gray-900">{event.customer?.type || "Guest"}</span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
              Event Properties
            </h4>
            {propertyEntries.length > 0 ? (
              <div className="space-y-3">
                <div className="divide-y divide-[#EAECEF] rounded-xl border border-[#EAECEF]">
                  {propertyEntries.map(([key, val]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 px-3.5 py-2 text-[12px]"
                    >
                      <span className="font-mono text-gray-500">{key}</span>
                      <span className="font-medium text-gray-900">{String(val)}</span>
                    </div>
                  ))}
                </div>
                <pre className="overflow-x-auto rounded-xl border border-[#EAECEF] bg-[#FAFAFB] p-3 font-mono text-[11px] text-gray-700">
                  {JSON.stringify(event.properties, null, 2)}
                </pre>
              </div>
            ) : (
              <p className="text-[12px] text-gray-500">No properties recorded for this event.</p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-[#EAECEF] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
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
  const session = useSession();
  const activeStore = getActiveStore(session);
  const storeId = activeStore?.storeId ?? activeStore?.id ?? null;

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

  // Frontend-only integration management state (persisted per store in localStorage)
  const [integrationsState, setIntegrationsState] = useState(() => ({
    storeId,
    items: loadStoreIntegrations(storeId),
  }));
  const customerIntegrations =
    integrationsState.storeId === storeId
      ? integrationsState.items
      : loadStoreIntegrations(storeId);

  const setCustomerIntegrations = (updater) => {
    setIntegrationsState((prev) => {
      const currentItems =
        prev.storeId === storeId ? prev.items : loadStoreIntegrations(storeId);
      const nextItems = typeof updater === "function" ? updater(currentItems) : updater;
      saveStoreIntegrations(storeId, nextItems);
      return { storeId, items: nextItems };
    });
  };

  const [editingIntegration, setEditingIntegration] = useState(null);
  const [deletingIntegration, setDeletingIntegration] = useState(null);

  // Clearly identified UI preview event activity state (used when backend event log API is unavailable)
  const [referenceNow] = useState(() => Date.now());
  const [previewEvents, setPreviewEvents] = useState(() => buildPreviewCustomerEvents());
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("all");
  const [eventTypeFilter, setEventTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedEvent, setSelectedEvent] = useState(null);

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

  const activeBuiltInCount = integrations.filter((item) => item.statusTone === "active").length;
  const activeCustomIntegrationCount = customerIntegrations.filter((item) => item.enabled).length;
  const activeIntegrationsCount = activeBuiltInCount + activeCustomIntegrationCount;

  const dashboardMetrics = useMemo(() => {
    const now = new Date();
    const totalEvents = previewEvents.length;
    const eventsToday = previewEvents.filter((evt) => isSameDay(evt.timestamp, now)).length;
    const failedEvents = previewEvents.filter((evt) => evt.status === "Failed").length;
    return {
      totalEvents,
      eventsToday,
      failedEvents,
    };
  }, [previewEvents]);

  const availableEventTypes = useMemo(() => {
    return Array.from(new Set(previewEvents.map((evt) => evt.eventName))).sort();
  }, [previewEvents]);

  const filteredEvents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const nowMs = referenceNow;
    const nowDate = new Date(referenceNow);

    return previewEvents.filter((evt) => {
      if (query) {
        const matchesQuery =
          evt.eventName.toLowerCase().includes(query) ||
          evt.id.toLowerCase().includes(query) ||
          evt.source.toLowerCase().includes(query) ||
          (evt.customer?.name || "").toLowerCase().includes(query) ||
          (evt.customer?.email || "").toLowerCase().includes(query);
        if (!matchesQuery) return false;
      }

      if (eventTypeFilter !== "all" && evt.eventName !== eventTypeFilter) {
        return false;
      }

      if (statusFilter !== "all" && evt.status !== statusFilter) {
        return false;
      }

      if (dateFilter !== "all") {
        const evtMs = new Date(evt.timestamp).getTime();
        if (Number.isNaN(evtMs)) return false;
        if (dateFilter === "today" && !isSameDay(evt.timestamp, nowDate)) {
          return false;
        }
        if (dateFilter === "7d" && nowMs - evtMs > 7 * 24 * 60 * 60 * 1000) {
          return false;
        }
        if (dateFilter === "30d" && nowMs - evtMs > 30 * 24 * 60 * 60 * 1000) {
          return false;
        }
      }

      return true;
    });
    },
    [previewEvents, searchQuery, dateFilter, eventTypeFilter, statusFilter, referenceNow]
  );

  const PAGE_SIZE = 5;
  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedEvents = filteredEvents.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    dateFilter !== "all" ||
    eventTypeFilter !== "all" ||
    statusFilter !== "all";

  const handleResetFilters = () => {
    setSearchQuery("");
    setDateFilter("all");
    setEventTypeFilter("all");
    setStatusFilter("all");
    setCurrentPage(1);
  };

  const handleToggleCustomerIntegration = (id) => {
    setCustomerIntegrations((prev) =>
      prev.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item))
    );
  };

  const handleSaveIntegrationConfig = (updated) => {
    setCustomerIntegrations((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      if (exists) {
        return prev.map((item) => (item.id === updated.id ? updated : item));
      }
      return [...prev, updated];
    });
    setEditingIntegration(null);
  };

  const handleDeleteIntegrationConfirm = () => {
    if (!deletingIntegration) return;
    setCustomerIntegrations((prev) => prev.filter((item) => item.id !== deletingIntegration.id));
    setDeletingIntegration(null);
  };

  const handleRestoreDefaults = () => {
    setCustomerIntegrations(DEFAULT_CUSTOMER_INTEGRATIONS.map((item) => ({ ...item })));
  };

  const handleAddCustomTracking = () => {
    const customTemplate = DEFAULT_CUSTOMER_INTEGRATIONS.find(
      (item) => item.id === "custom-tracking"
    );
    setEditingIntegration({
      ...(customTemplate || {
        fieldLabel: "Script / Endpoint Identifier",
        fieldPlaceholder: "https://tracking.example.com/pixel.js",
        description: "Configure a custom client-side pixel script or external tracking endpoint.",
      }),
      id: `custom-${Date.now()}`,
      name: "Custom Tracking",
      trackingId: "",
      notes: "",
      enabled: true,
      configured: false,
    });
  };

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
          {/* 1. Event Tracking Dashboard */}
          <section aria-label="Event tracking dashboard" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold text-gray-900">
                  Event tracking overview
                </h3>
                <p className="text-[12px] text-gray-500">
                  Summary of active tracking integrations and event delivery
                </p>
              </div>
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: GOLD_SOFT_BG,
                  color: GOLD_TEXT,
                  borderColor: GOLD_BORDER,
                }}
              >
                <Info size={11} />
                UI Preview metrics (backend event log API unavailable)
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#EAECEF] bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-gray-500">Total Events</span>
                  <Activity size={16} style={{ color: GOLD_TEXT }} />
                </div>
                <p className="mt-2 text-[22px] font-semibold text-gray-900">
                  {dashboardMetrics.totalEvents}
                </p>
                <p className="mt-1 text-[11px] text-gray-500">UI preview sample events</p>
              </div>

              <div className="rounded-2xl border border-[#EAECEF] bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-gray-500">Active Integrations</span>
                  <CheckCircle2 size={16} className="text-emerald-600" />
                </div>
                <p className="mt-2 text-[22px] font-semibold text-gray-900">
                  {activeIntegrationsCount}
                </p>
                <p className="mt-1 text-[11px] text-gray-500">
                  {activeCustomIntegrationCount} pixel{activeCustomIntegrationCount === 1 ? "" : "s"} ·{" "}
                  {activeBuiltInCount} built-in
                </p>
              </div>

              <div className="rounded-2xl border border-[#EAECEF] bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-gray-500">Events Today</span>
                  <Clock size={16} style={{ color: GOLD_TEXT }} />
                </div>
                <p className="mt-2 text-[22px] font-semibold text-gray-900">
                  {dashboardMetrics.eventsToday}
                </p>
                <p className="mt-1 text-[11px] text-gray-500">
                  {liveData
                    ? `Live sessions today: ${liveData.total_sessions ?? 0}`
                    : "UI preview today"}
                </p>
              </div>

              <div className="rounded-2xl border border-[#EAECEF] bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-gray-500">Failed Events</span>
                  <AlertTriangle
                    size={16}
                    className={
                      dashboardMetrics.failedEvents > 0 ? "text-red-600" : "text-gray-400"
                    }
                  />
                </div>
                <p className="mt-2 text-[22px] font-semibold text-gray-900">
                  {dashboardMetrics.failedEvents}
                </p>
                <p className="mt-1 text-[11px] text-gray-500">Requires attention in preview log</p>
              </div>
            </div>
          </section>

          {/* 2. Integration Management */}
          <div className="rounded-2xl border border-[#EAECEF] bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECEF] px-5 py-4">
              <div>
                <h3 className="text-[14px] font-semibold text-gray-900">
                  Integration management
                </h3>
                <p className="mt-0.5 text-[12px] text-gray-500">
                  Configure client-side marketing pixels and custom tracking integrations for this store
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {customerIntegrations.length < DEFAULT_CUSTOMER_INTEGRATIONS.length && (
                  <button
                    type="button"
                    onClick={handleRestoreDefaults}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
                  >
                    <RefreshCw size={13} />
                    <span>Restore defaults</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAddCustomTracking}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12px] font-medium text-white transition hover:opacity-90"
                  style={{ backgroundColor: GOLD_ACCENT }}
                >
                  <Plus size={14} />
                  <span>Add custom tracking</span>
                </button>
              </div>
            </div>

            {customerIntegrations.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <div
                  className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border"
                  style={{ backgroundColor: GOLD_SOFT_BG, borderColor: GOLD_BORDER }}
                >
                  <Activity size={22} style={{ color: GOLD_TEXT }} />
                </div>
                <h4 className="text-[15px] font-semibold text-gray-900">
                  No integrations configured
                </h4>
                <p className="mt-1 max-w-md text-[13px] leading-relaxed text-gray-500">
                  All pixel integrations have been removed from this view. Restore the standard
                  integrations or add a custom tracking configuration.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleRestoreDefaults}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
                  >
                    <RefreshCw size={14} />
                    <span>Restore default integrations</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
                {customerIntegrations.map((integration) => {
                  const statusMeta = getIntegrationStatusMeta(integration);
                  return (
                    <div
                      key={integration.id}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-[#EAECEF] bg-[#FAFAFB] p-4 transition hover:border-gray-300"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-[14px] font-semibold text-gray-900">
                                {integration.name}
                              </h4>
                              <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
                            </div>
                            <p className="mt-1 text-[12px] leading-relaxed text-gray-500">
                              {integration.description}
                            </p>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={integration.enabled}
                            aria-label={`Toggle ${integration.name}`}
                            onClick={() => handleToggleCustomerIntegration(integration.id)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                              integration.enabled
                                ? "border-transparent"
                                : "border-gray-200 bg-gray-200"
                            }`}
                            style={
                              integration.enabled ? { backgroundColor: GOLD_ACCENT } : undefined
                            }
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                integration.enabled ? "translate-x-6" : "translate-x-1"
                              }`}
                            />
                          </button>
                        </div>

                        {integration.trackingId && (
                          <div className="rounded-lg border border-[#EAECEF] bg-white px-2.5 py-1.5 text-[11px] text-gray-600">
                            <span className="text-gray-400">{integration.fieldLabel}: </span>
                            <span className="font-mono font-medium text-gray-800">
                              {integration.trackingId}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAECEF] pt-3">
                        <button
                          type="button"
                          onClick={() => setEditingIntegration(integration)}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition hover:opacity-90"
                          style={{
                            borderColor: GOLD_BORDER,
                            backgroundColor: GOLD_SOFT_BG,
                            color: GOLD_TEXT,
                          }}
                        >
                          <Settings size={13} />
                          <span>Configure</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingIntegration(integration)}
                            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
                            aria-label={`Edit ${integration.name}`}
                          >
                            <Pencil size={12} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingIntegration(integration)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-red-600 transition hover:bg-red-50"
                            aria-label={`Delete ${integration.name}`}
                          >
                            <Trash2 size={12} />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Customer Event Activity */}
          <div className="rounded-2xl border border-[#EAECEF] bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECEF] px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[14px] font-semibold text-gray-900">
                    Customer event activity
                  </h3>
                  <span
                    className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                    style={{
                      backgroundColor: GOLD_SOFT_BG,
                      color: GOLD_TEXT,
                      borderColor: GOLD_BORDER,
                    }}
                  >
                    UI Preview
                  </span>
                </div>
                <p className="mt-0.5 text-[12px] text-gray-500">
                  Recent customer events and delivery status (preview dataset shown while backend event logs are unavailable)
                </p>
              </div>

              {previewEvents.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setPreviewEvents([]);
                    setCurrentPage(1);
                  }}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12px] font-medium text-gray-600 transition hover:bg-gray-50"
                >
                  Clear preview
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPreviewEvents(buildPreviewCustomerEvents());
                    setCurrentPage(1);
                  }}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
                >
                  Load UI preview data
                </button>
              )}
            </div>

            {/* Filters Bar */}
            <div className="grid grid-cols-1 gap-3 border-b border-[#EAECEF] bg-[#FAFAFB] px-5 py-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search event, customer, ID..."
                  aria-label="Search customer events"
                  className="w-full rounded-lg border border-gray-200 bg-white py-2 pr-3 pl-8 text-[12px] text-gray-900 outline-none transition focus:border-[#B08D57]"
                />
              </div>

              <div className="relative">
                <Calendar
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
                />
                <select
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  aria-label="Filter by date"
                  className="w-full rounded-lg border border-gray-200 bg-white py-2 pr-3 pl-8 text-[12px] text-gray-700 outline-none transition focus:border-[#B08D57]"
                >
                  <option value="all">All dates</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>
              </div>

              <select
                value={eventTypeFilter}
                onChange={(e) => {
                  setEventTypeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by event type"
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[12px] text-gray-700 outline-none transition focus:border-[#B08D57]"
              >
                <option value="all">All event types</option>
                {availableEventTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by status"
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[12px] text-gray-700 outline-none transition focus:border-[#B08D57]"
              >
                <option value="all">All statuses</option>
                <option value="Delivered">Delivered</option>
                <option value="Pending">Pending</option>
                <option value="Failed">Failed</option>
              </select>
            </div>

            {previewEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <Activity size={24} className="mb-2 text-gray-300" />
                <h4 className="text-[14px] font-semibold text-gray-900">
                  No customer event activity
                </h4>
                <p className="mt-1 max-w-md text-[12px] text-gray-500">
                  No customer events are currently displayed. Load the UI preview dataset to inspect
                  the event activity table and details drawer.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewEvents(buildPreviewCustomerEvents());
                    setCurrentPage(1);
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12px] font-medium text-white transition hover:opacity-90"
                  style={{ backgroundColor: GOLD_ACCENT }}
                >
                  Load UI preview data
                </button>
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <Search size={22} className="mb-2 text-gray-300" />
                <h4 className="text-[14px] font-semibold text-gray-900">
                  No matching customer events
                </h4>
                <p className="mt-1 text-[12px] text-gray-500">
                  Try adjusting your search query or filters to see matching events.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-4 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-[#EAECEF] bg-[#FAFAFB] text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
                        <th className="px-5 py-3">Event Name</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Event ID</th>
                        <th className="px-4 py-3">Event Date</th>
                        <th className="px-4 py-3">Source</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAECEF]">
                      {paginatedEvents.map((evt) => (
                        <tr key={evt.id} className="transition hover:bg-[#FAFAFB]">
                          <td className="px-5 py-3.5 font-mono font-medium text-gray-900">
                            {evt.eventName}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <User size={13} className="shrink-0 text-gray-400" />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-gray-900">
                                  {evt.customer?.name || "Guest Visitor"}
                                </p>
                                {evt.customer?.email && evt.customer.email !== "—" && (
                                  <p className="truncate text-[11px] text-gray-500">
                                    {evt.customer.email}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-gray-600">{evt.id}</td>
                          <td className="px-4 py-3.5 text-gray-600">
                            {formatTimestamp(evt.timestamp)}
                          </td>
                          <td className="px-4 py-3.5 text-gray-700">{evt.source}</td>
                          <td className="px-4 py-3.5">
                            <StatusBadge
                              label={evt.status}
                              tone={getEventStatusTone(evt.status)}
                            />
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedEvent(evt)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50"
                            >
                              <Eye size={13} />
                              <span>View Details</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAECEF] px-5 py-3 text-[12px] text-gray-600">
                  <span>
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safePage * PAGE_SIZE, filteredEvents.length)} of{" "}
                    {filteredEvents.length} events
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={safePage <= 1}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <ChevronLeft size={14} />
                      <span>Previous</span>
                    </button>
                    <span className="px-1 font-medium text-gray-700">
                      Page {safePage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage >= totalPages}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span>Next</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              </>
            )}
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

      <IntegrationConfigModal
        key={editingIntegration?.id || "none"}
        integration={editingIntegration}
        onClose={() => setEditingIntegration(null)}
        onSave={handleSaveIntegrationConfig}
      />

      <ConfirmationModal
        isOpen={Boolean(deletingIntegration)}
        onClose={() => setDeletingIntegration(null)}
        onConfirm={handleDeleteIntegrationConfirm}
        title="Delete integration?"
        message={`Are you sure you want to remove ${deletingIntegration?.name || "this integration"} from this store?`}
        itemName={deletingIntegration?.name || ""}
        itemType="Integration"
        confirmText="Delete integration"
      />

      <EventActivityDetailsDrawer
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  );
}
