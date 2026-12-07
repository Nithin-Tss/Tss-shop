import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ExternalLink,
  Eye,
  Globe,
  Info,
  Monitor,
  Package,
  Power,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  X,
} from "lucide-react";
import { apiGet, openStorefront, storeBaseUrl } from "@/lib/api";
import { getActiveStore, storeCan, useSession } from "@/lib/auth";

/*
 * Settings → Sales channels.
 *
 * Reads the store's real sales channels from GET /api/v1/catalog/sales-channels/
 * and product channel assignments from GET /api/v1/catalog/products/ (both gated by
 * products.view). SalesChannelViewSet is read-only (ListModelMixin), so channel-level
 * connect/disconnect mutations are disabled with clear explanations, while real
 * actions (inspect details, open Online Store, configure Online Store theme, and edit
 * per-product channel publishing in Products/Collections) work cleanly.
 */

const GOLD_ACCENT = "#B08D57";
const GOLD_TEXT = "#8F6B32";
const GOLD_SOFT_BG = "#FBF4E8";
const GOLD_BORDER = "rgba(176, 141, 87, 0.35)";

const CHANNEL_META = {
  online: {
    icon: Globe,
    description:
      "Your store's public website and theme storefront where shoppers browse and check out.",
    statusLabel: "Active",
    hasWebStorefront: true,
  },
  pos: {
    icon: Monitor,
    description:
      "In-person retail channel identifier available when assigning products and collections.",
    statusLabel: "Available",
    hasWebStorefront: false,
  },
  shop: {
    icon: ShoppingBag,
    description:
      "Shop channel identifier available when assigning products, collections, and catalogs.",
    statusLabel: "Available",
    hasWebStorefront: false,
  },
};

function ChannelStatusBadge({ type }) {
  const isOnline = type === "online";
  const label = CHANNEL_META[type]?.statusLabel || "Available";
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
      style={
        isOnline
          ? { backgroundColor: "#ECFDF3", color: "#067647" }
          : { backgroundColor: "#F1F5F9", color: "#475569" }
      }
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: isOnline ? "#12B76A" : "#94A3B8" }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

function ChannelDetailsModal({
  channel,
  products,
  totalProducts,
  storefrontUrl,
  onClose,
  onConfigure,
}) {
  useEffect(() => {
    if (!channel) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [channel, onClose]);

  if (!channel) return null;

  const meta = CHANNEL_META[channel.type] || {
    icon: Store,
    description: "Sales channel registered on this store.",
    statusLabel: "Available",
    hasWebStorefront: false,
  };
  const ChannelIcon = meta.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="channel-detail-title"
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
              <ChannelIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 id="channel-detail-title" className="truncate text-base font-semibold text-ink">
                  {channel.name}
                </h3>
                <ChannelStatusBadge type={channel.type} />
              </div>
              <p className="text-xs text-slate-500">Channel type: {channel.type}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close channel details"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm">
          <p className="leading-relaxed text-slate-600">{meta.description}</p>

          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-slate-500">Channel status</dt>
              <dd className="mt-1">
                <ChannelStatusBadge type={channel.type} />
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Associated products</dt>
              <dd className="mt-1 font-semibold text-ink">
                {products.length} {totalProducts > products.length ? `(of loaded)` : ""}
              </dd>
            </div>
            {meta.hasWebStorefront && storefrontUrl && (
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Storefront URL</dt>
                <dd className="mt-1 truncate font-mono text-xs text-slate-700">{storefrontUrl}</dd>
              </div>
            )}
          </dl>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Assigned products ({products.length})
              </p>
              <Link
                to="/admin/online-store/products"
                className="text-xs font-medium underline hover:opacity-80"
                style={{ color: GOLD_TEXT }}
              >
                Manage in Products
              </Link>
            </div>
            {products.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
                No loaded products are assigned to this channel yet.
              </p>
            ) : (
              <ul className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                {products.slice(0, 10).map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                  >
                    <Link
                      to={`/admin/online-store/products/${p.id}`}
                      className="truncate font-medium text-ink hover:underline"
                    >
                      {p.title}
                    </Link>
                    <span className="shrink-0 capitalize text-slate-500">{p.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5">
          {meta.hasWebStorefront && (
            <>
              <button
                type="button"
                onClick={() => openStorefront("/")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-ink hover:bg-slate-50"
              >
                Open channel
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onConfigure}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
                style={{ backgroundColor: GOLD_ACCENT }}
              >
                Configure
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-ink hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function groupProductsByChannel(channels, products) {
  const map = new Map();
  channels.forEach((ch) => map.set(ch.id, []));
  products.forEach((p) => {
    const assigned = Array.isArray(p.sales_channels) ? p.sales_channels : [];
    assigned.forEach((cid) => {
      if (map.has(cid)) map.get(cid).push(p);
    });
  });
  return map;
}

export default function SalesChannelsSettings({ onOpenSection }) {
  const navigate = useNavigate();
  const session = useSession();
  const activeStore = getActiveStore(session);
  const storeId = activeStore?.storeId || "";

  const canViewProducts = storeCan(activeStore, "products.view");
  const canEditTheme = storeCan(activeStore, "themes.manage");

  const [state, setState] = useState({
    storeId: "",
    channels: [],
    products: [],
    error: "",
  });
  const [selectedChannel, setSelectedChannel] = useState(null);

  useEffect(() => {
    if (!storeId) return undefined;
    if (!canViewProducts) return undefined;
    let cancelled = false;

    Promise.all([
      apiGet("/api/v1/catalog/sales-channels/"),
      apiGet("/api/v1/catalog/products/?page=1&page_size=100"),
    ]).then(([channelsRes, productsRes]) => {
      if (cancelled) return;
      const channelRows = channelsRes.ok
        ? (channelsRes.data?.results ?? channelsRes.data ?? [])
        : [];
      const productRows = productsRes?.ok
        ? (productsRes.data?.results ?? productsRes.data ?? [])
        : [];
      setState({
        storeId,
        channels: Array.isArray(channelRows) ? channelRows : [],
        products: Array.isArray(productRows) ? productRows : [],
        error: channelsRes.ok ? "" : channelsRes.error || "Could not load sales channels.",
      });
    });

    return () => {
      cancelled = true;
    };
  }, [storeId, canViewProducts]);

  const loading = Boolean(storeId && canViewProducts) && state.storeId !== storeId;
  const channels = state.storeId === storeId && canViewProducts ? state.channels : [];
  const products = state.storeId === storeId && canViewProducts ? state.products : [];
  const error = state.storeId === storeId ? state.error : "";

  const productsByChannel = groupProductsByChannel(channels, products);

  const baseUrl = activeStore?.storeSlug ? storeBaseUrl(activeStore) : "";
  const storefrontUrl = baseUrl ? `${baseUrl}/` : "";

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
              <Store className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink">Sales channels</h2>
              <p className="mt-1 text-sm text-slate-500">
                Manage the channels where customers can discover and purchase your products.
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
            {canViewProducts && (
              <Link
                to="/admin/online-store/products"
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold text-white transition hover:opacity-90"
                style={{ backgroundColor: GOLD_ACCENT }}
              >
                <Package className="h-4 w-4" aria-hidden="true" />
                Product publishing
              </Link>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <p>
            Sales channels are listed from your store&apos;s catalog configuration. Per-product and
            per-collection channel availability can be edited in{" "}
            <Link
              to="/admin/online-store/products"
              className="font-medium underline"
              style={{ color: GOLD_TEXT }}
            >
              Products
            </Link>{" "}
            and{" "}
            <Link
              to="/admin/online-store/collections"
              className="font-medium underline"
              style={{ color: GOLD_TEXT }}
            >
              Collections
            </Link>
            ; connecting or disconnecting standalone channels requires backend channel-management
            APIs.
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

      {/* CHANNELS LIST OR EMPTY STATE */}
      <section
        aria-labelledby="sales-channels-list-heading"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 id="sales-channels-list-heading" className="text-sm font-semibold text-ink">
              Store sales channels {!loading && canViewProducts ? `(${channels.length})` : ""}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Channels available on {activeStore?.storeName || "your store"}.
            </p>
          </div>
        </div>

        {!canViewProducts ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Viewing sales channels requires <code className="font-mono text-xs">products.view</code>{" "}
            permission.
          </div>
        ) : loading ? (
          <div className="space-y-3 p-5" aria-busy="true">
            <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100" />
            <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : channels.length === 0 ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center px-6 py-12 text-center">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-full"
              style={{
                backgroundColor: GOLD_SOFT_BG,
                color: GOLD_TEXT,
                border: `1px solid ${GOLD_BORDER}`,
              }}
            >
              <Store className="h-7 w-7" aria-hidden="true" />
            </div>

            <h3 className="mt-5 text-lg font-semibold text-ink">No sales channels configured</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
              No additional sales channels are currently configured for this store.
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
              <Link
                to="/admin/online-store/products"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-slate-50"
              >
                Open Products
              </Link>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {channels.map((channel) => {
              const meta = CHANNEL_META[channel.type] || {
                icon: Store,
                description: "Sales channel configured on this store.",
                hasWebStorefront: false,
              };
              const ChannelIcon = meta.icon;
              const assignedProducts = productsByChannel.get(channel.id) || [];

              return (
                <li
                  key={channel.id}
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
                      <ChannelIcon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink">{channel.name}</p>
                        <ChannelStatusBadge type={channel.type} />
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{meta.description}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {assignedProducts.length} associated product
                        {assignedProducts.length === 1 ? "" : "s"}
                        {meta.hasWebStorefront && storefrontUrl ? ` · ${storefrontUrl}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedChannel(channel)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Details
                    </button>

                    {meta.hasWebStorefront ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openStorefront("/")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
                        >
                          Open
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {canEditTheme && (
                          <button
                            type="button"
                            onClick={() => navigate("/admin/online-store/customize")}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            Configure
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled
                        title="Standalone channel configuration requires backend channel-management APIs"
                        className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-400 opacity-60"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                        Configure
                      </button>
                    )}

                    <button
                      type="button"
                      disabled
                      title="Connecting or disconnecting channels requires backend channel-management APIs"
                      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-400 opacity-60"
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      Disconnect
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ChannelDetailsModal
        channel={selectedChannel}
        products={selectedChannel ? productsByChannel.get(selectedChannel.id) || [] : []}
        totalProducts={products.length}
        storefrontUrl={storefrontUrl}
        onClose={() => setSelectedChannel(null)}
        onConfigure={() => navigate("/admin/online-store/customize")}
      />
    </div>
  );
}
