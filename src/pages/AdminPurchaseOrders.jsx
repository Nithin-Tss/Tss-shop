import { useEffect, useMemo, useState } from "react";
import { Search, Columns3 } from "lucide-react";
import AdminSidebar, { AdminHeader, PageIcon } from "@/components/AdminSidebar";
import { apiGet, apiPost } from "@/lib/api";
import Icon from "@/components/Icons";

const asList = (data) => (Array.isArray(data) ? data : data?.results || []);

// apiPost/apiPut/apiPatch return { formError, fieldErrors } on failure, never `.error` — read the
// real server message from there instead of falling straight to a generic fallback string.
function apiErrorMessage(res, fallback) {
  return res.formError || Object.values(res.fieldErrors || {})[0] || fallback;
}

const STATUS_STYLES = {
  draft: "bg-slate-100 text-slate-600",
  ordered: "bg-slate-100 text-ink",
  partially_received: "bg-amber-50 text-amber-700",
  received: "bg-violet-100 text-violet-600",
  cancelled: "bg-orange-50 text-orange-700",
};

const STATUS_LABELS = {
  partially_received: "Partially received",
};

const inputCls =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-charcoal-navy outline-none focus:border-orange-600 focus:ring-1 focus:ring-orange-600";

function ModalShell({ title, onClose, children, wide = false }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${wide ? "max-w-3xl" : "max-w-xl"} rounded-xl bg-white shadow-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-charcoal-navy">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-orange-600 cursor-pointer"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const money = (n) =>
  n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function CreatePurchaseOrderModal({ variants, locations, onClose, onCreated }) {
  const [supplier, setSupplier] = useState("");
  const [locationId, setLocationId] = useState(locations[0]?.id || "");
  const [items, setItems] = useState([]); // [{ variant, quantity, unit_cost }]
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const byId = useMemo(() => new Map(variants.map((v) => [String(v.id), v])), [variants]);
  const picked = new Set(items.map((i) => String(i.variant)));

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return variants
      .filter((v) => !picked.has(String(v.id)))
      .filter((v) => !q || `${v.product} ${v.options} ${v.sku}`.toLowerCase().includes(q))
      .slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variants, query, items]);

  const addVariant = (v) => {
    setItems((prev) => [...prev, { variant: v.id, quantity: 1, unit_cost: "" }]);
    setQuery("");
  };

  const setQty = (id, value) =>
    setItems((prev) =>
      prev.map((i) =>
        i.variant === id ? { ...i, quantity: Math.max(1, parseInt(value, 10) || 1) } : i
      )
    );

  const setCost = (id, value) =>
    setItems((prev) => prev.map((i) => (i.variant === id ? { ...i, unit_cost: value } : i)));

  const lineTotal = (i) => i.quantity * (parseFloat(i.unit_cost) || 0);
  const totalUnits = items.reduce((n, i) => n + i.quantity, 0);
  const totalCost = items.reduce((n, i) => n + lineTotal(i), 0);
  const costsValid = items.every((i) => i.unit_cost !== "" && parseFloat(i.unit_cost) >= 0);
  const canSubmit = supplier.trim() && locationId && items.length > 0 && costsValid && !saving;

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError("");
    const res = await apiPost("/api/v1/purchase-orders/", {
      supplier_name: supplier.trim(),
      destination_location: locationId,
      items: items.map((i) => ({ ...i, unit_cost: parseFloat(i.unit_cost).toFixed(2) })),
    });
    setSaving(false);
    if (res.ok) {
      onCreated();
      onClose();
    } else {
      setError(apiErrorMessage(res, "Could not create the purchase order."));
    }
  };

  return (
    <ModalShell title="Create purchase order" onClose={onClose} wide>
      <form onSubmit={submit}>
        <div className="space-y-5 p-6 max-h-[68vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="rounded-lg bg-orange-50 px-4 py-2.5 text-xs text-orange-700"
            >
              {error}
            </div>
          )}
          <div>
            <label htmlFor="po-supplier" className="mb-1.5 block text-xs font-medium">
              Supplier
            </label>
            <input
              id="po-supplier"
              className={inputCls}
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="Supplier name"
              maxLength={255}
              required
            />
          </div>

          <div>
            <label htmlFor="po-destination" className="mb-1.5 block text-xs font-medium">
              Destination location
            </label>
            <select
              id="po-destination"
              className={inputCls}
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              required
            >
              {locations.length === 0 && <option value="">No locations</option>}
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            {locations.length === 0 && (
              <p className="mt-1 text-xs text-orange-700">
                Add a location in Settings → Locations first.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="po-search" className="mb-1.5 block text-xs font-medium">
              Add products
            </label>
            <div className="relative">
              <input
                id="po-search"
                className={inputCls}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products by name or SKU"
                autoComplete="off"
              />
              {query.trim() && (
                <ul className="absolute z-10 mt-1 w-full max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                  {matches.length === 0 ? (
                    <li className="px-3 py-2.5 text-sm text-slate-500">No matching products</li>
                  ) : (
                    matches.map((v) => (
                      <li key={v.id}>
                        <button
                          type="button"
                          onClick={() => addVariant(v)}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-100 cursor-pointer"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{v.product}</span>
                            <span className="block truncate text-xs text-slate-500">
                              {[v.options, v.sku && `SKU ${v.sku}`].filter(Boolean).join(" · ") ||
                                "Default variant"}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs text-slate-500">
                            {v.stock} in stock
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </div>
          </div>

          {items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
              Search above to add the products you want to restock.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-150 text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2 text-right">In stock</th>
                    <th className="px-3 py-2 text-right">Quantity to order</th>
                    <th className="px-3 py-2 text-right">Unit cost</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="w-8 px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {items.map((it) => {
                    const v = byId.get(String(it.variant));
                    return (
                      <tr key={it.variant}>
                        <td className="px-3 py-2">
                          <span className="block font-medium">{v?.product || "Product"}</span>
                          <span className="block text-xs text-slate-500">
                            {[v?.options, v?.sku && `SKU ${v.sku}`].filter(Boolean).join(" · ") ||
                              "Default variant"}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-slate-600">{v?.stock ?? 0}</td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min="1"
                            aria-label={`Quantity of ${v?.product || "product"}`}
                            value={it.quantity}
                            onChange={(e) => setQty(it.variant, e.target.value)}
                            className="h-8 w-20 rounded-lg border border-slate-200 px-2 text-right text-sm outline-none focus:border-orange-600"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Unit cost of ${v?.product || "product"}`}
                            value={it.unit_cost}
                            onChange={(e) => setCost(it.variant, e.target.value)}
                            placeholder="0.00"
                            required
                            className="h-8 w-24 rounded-lg border border-slate-200 px-2 text-right text-sm outline-none focus:border-orange-600"
                          />
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {money(lineTotal(it))}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            aria-label="Remove product"
                            onClick={() =>
                              setItems((p) => p.filter((i) => i.variant !== it.variant))
                            }
                            className="text-slate-400 hover:text-orange-700 cursor-pointer"
                          >
                            <Icon name="x" className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-6 py-4">
          <span className="text-sm text-slate-600">
            {items.length} product{items.length === 1 ? "" : "s"} · {totalUnits} unit
            {totalUnits === 1 ? "" : "s"} · Total {money(totalCost)}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Creating…" : "Create purchase order"}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}

// Receive some or all of each line on an ordered/partially-received purchase order
function ReceiveModal({ order, locations, onClose, onDone }) {
  const items = order.items || [];
  const [locationId, setLocationId] = useState(
    order.destination_location || locations[0]?.id || ""
  );
  const [quantities, setQuantities] = useState(() => {
    const initial = {};
    items.forEach((it) => {
      const outstanding = it.outstanding_quantity ?? it.quantity - (it.received_quantity || 0);
      initial[it.id] = Math.max(0, outstanding);
    });
    return initial;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleQtyChange = (itemId, outstanding, value) => {
    const raw = parseInt(value, 10);
    const qty = Number.isNaN(raw) ? 0 : Math.max(0, Math.min(outstanding, raw));
    setQuantities((prev) => ({ ...prev, [itemId]: qty }));
  };

  const lines = items
    .map((it) => ({ item: it.id, quantity: quantities[it.id] }))
    .filter((line) => Number(line.quantity) > 0);

  const submit = async (e) => {
    e.preventDefault();
    if (lines.length === 0) return;
    setSaving(true);
    setError("");
    const res = await apiPost(`/api/v1/purchase-orders/${order.id}/receive/`, {
      location: locationId,
      items: lines,
    });
    setSaving(false);
    if (res.ok) {
      const updated = res.data;
      if (updated?.status === "partially_received") {
        const outstanding = (updated.items || []).reduce(
          (sum, it) => sum + (it.outstanding_quantity ?? 0),
          0
        );
        onDone(
          `${order.po_number} partially received, ${outstanding} unit${outstanding === 1 ? "" : "s"} outstanding.`
        );
      } else {
        onDone(`${order.po_number} received into stock.`);
      }
      onClose();
    } else {
      setError(apiErrorMessage(res, "Could not receive this purchase order."));
    }
  };

  return (
    <ModalShell title={`Receive ${order.po_number}`} onClose={onClose} wide>
      <form onSubmit={submit}>
        <div className="space-y-4 p-6 max-h-[68vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="rounded-lg bg-orange-50 px-4 py-2.5 text-xs text-orange-700"
            >
              {error}
            </div>
          )}
          {locations.length === 0 && (
            <p className="text-xs text-orange-700">Add a location in Settings → Locations first.</p>
          )}
          <div>
            <label htmlFor="po-location" className="mb-1.5 block text-xs font-medium">
              Receive stock into
            </label>
            <select
              id="po-location"
              className={inputCls}
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
            >
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-110 text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2 text-right">Ordered</th>
                  <th className="px-3 py-2 text-right">Received</th>
                  <th className="px-3 py-2 text-right w-28">Receive now</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((it) => {
                  const outstanding =
                    it.outstanding_quantity ?? it.quantity - (it.received_quantity || 0);
                  return (
                    <tr key={it.id}>
                      <td className="px-3 py-2">
                        <span className="block font-medium">{it.product_title || "Product"}</span>
                        <span className="block text-xs text-slate-500">
                          {it.sku ? `SKU ${it.sku}` : "—"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600">{it.quantity}</td>
                      <td className="px-3 py-2 text-right text-slate-600">
                        {it.received_quantity || 0}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {outstanding === 0 ? (
                          <span className="text-xs font-medium text-emerald-700">
                            Fully received
                          </span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            max={outstanding}
                            aria-label={`Receive now for ${it.product_title || "product"}`}
                            value={quantities[it.id] ?? 0}
                            onChange={(e) => handleQtyChange(it.id, outstanding, e.target.value)}
                            className="h-8 w-20 rounded-lg border border-slate-200 px-2 text-right text-sm outline-none focus:border-orange-600"
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !locationId || lines.length === 0}
            className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Receiving…" : "Receive stock"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// Professional SVG illustration representing purchase orders (clipboard with itemized rows & supplier shipment)
function PurchaseOrdersIllustration({ className = "h-40 w-48" }) {
  return (
    <svg
      viewBox="0 0 200 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        {/* Soft drop shadows */}
        <filter id="po-shadow" x="35" y="15" width="130" height="135" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#111827" floodOpacity="0.08" />
        </filter>
        <filter id="box-shadow" x="105" y="80" width="70" height="70" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#111827" floodOpacity="0.12" />
        </filter>
      </defs>

      {/* Decorative ambient background circle */}
      <circle cx="100" cy="80" r="66" fill="rgba(234,88,12,0.08)" opacity="0.75" />

      {/* Clipboard base */}
      <rect
        x="48"
        y="22"
        width="104"
        height="120"
        rx="10"
        fill="#FFFFFF"
        stroke="rgba(24,24,27,0.12)"
        strokeWidth="1.5"
        filter="url(#po-shadow)"
      />

      {/* Clipboard top clip */}
      <rect x="80" y="17" width="40" height="11" rx="4" fill="#111827" />
      <circle cx="100" cy="22" r="2.5" fill="rgba(234,88,12,0.08)" />

      {/* Document rows & placeholders */}
      {/* Header bar */}
      <rect x="62" y="38" width="48" height="6" rx="3" fill="rgba(24,24,27,0.22)" />
      <rect x="126" y="38" width="14" height="6" rx="3" fill="rgba(24,24,27,0.12)" />

      {/* Item row 1 */}
      <circle cx="66" cy="56" r="3.5" fill="#111827" />
      <rect x="76" y="53.5" width="42" height="5" rx="2.5" fill="rgba(24,24,27,0.12)" />
      <rect x="126" y="53.5" width="14" height="5" rx="2.5" fill="rgba(24,24,27,0.06)" />

      {/* Item row 2 */}
      <circle cx="66" cy="72" r="3.5" fill="#111827" />
      <rect x="76" y="69.5" width="34" height="5" rx="2.5" fill="rgba(24,24,27,0.12)" />
      <rect x="126" y="69.5" width="14" height="5" rx="2.5" fill="rgba(24,24,27,0.06)" />

      {/* Item row 3 */}
      <circle cx="66" cy="88" r="3.5" fill="rgba(24,24,27,0.22)" />
      <rect x="76" y="85.5" width="46" height="5" rx="2.5" fill="rgba(24,24,27,0.12)" />
      <rect x="126" y="85.5" width="14" height="5" rx="2.5" fill="rgba(24,24,27,0.06)" />

      {/* Item row 4 (faint) */}
      <rect x="76" y="101.5" width="28" height="5" rx="2.5" fill="rgba(234,88,12,0.08)" />
      <rect x="126" y="101.5" width="14" height="5" rx="2.5" fill="rgba(234,88,12,0.08)" />

      {/* Supplier Delivery Box (Overlapping 3D angle) */}
      <g filter="url(#box-shadow)">
        {/* Box side left */}
        <path d="M112 108 L136 120 L136 142 L112 130 Z" fill="#B08D57" />
        {/* Box side right */}
        <path d="M136 120 L160 108 L160 130 L136 142 Z" fill="#B08D57" />
        {/* Box top face */}
        <path d="M136 96 L160 108 L136 120 L112 108 Z" fill="rgba(234,88,12,0.25)" />
        {/* Packing tape */}
        <path
          d="M132 102 L140 106 L140 142 L132 138 Z"
          fill="rgba(234,88,12,0.25)"
          opacity="0.85"
        />
      </g>
    </svg>
  );
}

export default function AdminPurchaseOrders() {
  const [orders, setOrders] = useState([]);
  const [locations, setLocations] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [receiving, setReceiving] = useState(null);
  const [notice, setNotice] = useState("");

  const flash = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 4500);
  };

  const loadData = async () => {
    try {
      const [poRes, locRes, prodRes] = await Promise.all([
        apiGet("/api/v1/purchase-orders/"),
        apiGet("/api/v1/inventory/locations/"),
        apiGet("/api/v1/catalog/products/"),
      ]);
      if (poRes.ok) setOrders(asList(poRes.data));
      else flash(poRes.error || "Could not load purchase orders.");
      if (locRes.ok) setLocations(asList(locRes.data));
      if (prodRes.ok) setProducts(asList(prodRes.data));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // Load once on mount; loadData only sets state after the requests resolve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const variants = useMemo(
    () =>
      products.flatMap((p) =>
        (p.variants || []).map((v) => ({
          id: v.id,
          product: p.title,
          options: Object.values(v.options || {})
            .filter(Boolean)
            .join(" / "),
          sku: v.sku || "",
          stock: v.quantity ?? 0,
        }))
      ),
    [products]
  );

  const runAction = async (order, action, message) => {
    const res = await apiPost(`/api/v1/purchase-orders/${order.id}/${action}/`);
    if (res.ok) {
      flash(message);
      loadData();
    } else {
      flash(apiErrorMessage(res, "Action failed."));
    }
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (filterStatus !== "all" && (order.status || "").toLowerCase() !== filterStatus) {
        return false;
      }
      if (!q) return true;
      return (
        (order.po_number || "").toLowerCase().includes(q) ||
        (order.supplier_name || "").toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, filterStatus]);

  return (
    <div
      className="min-h-screen overflow-x-clip bg-white text-charcoal-navy"
      style={{ overflowX: "clip" }}
    >
      <AdminHeader />

      {/* BODY LAYOUT */}
      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        {/* SIDEBAR */}
        <AdminSidebar />

        {/* MAIN CONTENT AREA */}
        <main className="min-w-0 flex-1 bg-slate-100 px-4 sm:px-8 py-6 max-w-full admin-help-pad">
          {/* TITLE & HEADER */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h1 className="flex items-center gap-2.5 text-[20px] sm:text-[22px] font-bold text-charcoal-navy">
              <PageIcon name="purchase_orders" />
              Purchase orders
            </h1>
            {orders.length > 0 && (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="shrink-0 whitespace-nowrap rounded-lg bg-orange-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-orange-600/90 cursor-pointer"
              >
                Create purchase order
              </button>
            )}
          </div>

          {/* NOTIFICATION FEEDBACK */}
          {notice && (
            <div
              role="alert"
              className="mb-4 flex items-center justify-between rounded-lg bg-slate-100 px-4 py-2.5 text-sm text-ink border border-[rgba(24,24,27,0.22)]"
            >
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice("")}
                className="text-xs font-semibold hover:underline cursor-pointer ml-3"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* MAIN CARD CONTAINER */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            {/* FULL-WIDTH SEARCH & FILTER TOOLBAR */}
            <div className="flex items-center justify-between border-b border-slate-200 px-3 sm:px-4 py-2.5 bg-white">
              {/* Left: View Filter (All ⇅) + Search input */}
              <div className="flex items-center gap-2 flex-1 max-w-xl">
                {/* View dropdown: All ⇅ matching Shopify layout */}
                <div className="relative">
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    aria-label="Filter purchase orders"
                    className="h-9 appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-7 text-xs sm:text-sm font-medium text-charcoal-navy outline-none hover:bg-slate-100 cursor-pointer transition"
                  >
                    <option value="all">All</option>
                    <option value="draft">Draft</option>
                    <option value="ordered">Ordered</option>
                    <option value="partially_received">Partially received</option>
                    <option value="received">Received</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <Icon
                    name="chevrons-up-down"
                    className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                  />
                </div>

                {/* Search input with magnifying glass */}
                <div className="relative flex items-center w-full">
                  <span className="pointer-events-none absolute left-3 text-slate-400">
                    <Search className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search and filter"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-xs sm:text-sm text-charcoal-navy placeholder:text-slate-400 outline-none focus:border-orange-600 focus:ring-1 focus:ring-orange-600"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <Icon name="x" className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Right: Columns / Table views icon matching screenshot */}
              <button
                type="button"
                title="Table columns & view"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition shrink-0 ml-2 cursor-pointer"
              >
                <Columns3 className="h-4 w-4" strokeWidth={1.8} />
              </button>
            </div>

            {/* CONTENT AREA: EMPTY STATE OR DATA TABLE */}
            {loading ? (
              <div className="py-24 text-center text-sm text-slate-600">
                Loading purchase orders…
              </div>
            ) : filteredOrders.length === 0 ? (
              searchQuery || filterStatus !== "all" ? (
                /* Search / Filter yields no items */
                <div className="py-20 text-center px-4">
                  <div className="mx-auto flex max-w-sm flex-col items-center justify-center">
                    <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-charcoal-navy">
                      <PageIcon name="purchase_orders" />
                    </span>
                    <p className="font-semibold text-base text-charcoal-navy">
                      No matching purchase orders
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {searchQuery
                        ? `No purchase orders match "${searchQuery}".`
                        : "No purchase orders match the selected filter."}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setFilterStatus("all");
                      }}
                      className="mt-4 inline-flex items-center rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-charcoal-navy hover:bg-slate-100 transition cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </div>
                </div>
              ) : (
                /* Default Centered Empty State matching Shopify screenshot */
                <div className="py-20 sm:py-24 text-center px-4 bg-white">
                  <div className="mx-auto flex max-w-md flex-col items-center justify-center">
                    {/* Illustration */}
                    <div className="mb-5 flex justify-center">
                      <PurchaseOrdersIllustration className="h-36 w-44 sm:h-40 sm:w-48" />
                    </div>

                    {/* Heading */}
                    <h2 className="text-[17px] sm:text-[18px] font-semibold text-charcoal-navy mb-2">
                      Manage your purchase orders
                    </h2>

                    {/* Description */}
                    <p className="text-sm text-slate-500 max-w-sm leading-relaxed mb-6">
                      Track and receive inventory ordered from suppliers.
                    </p>

                    {/* Primary Button */}
                    <button
                      type="button"
                      onClick={() => setIsCreateOpen(true)}
                      className="inline-flex items-center justify-center rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600/90 transition shadow-xs cursor-pointer active:scale-[0.98]"
                    >
                      Create purchase order
                    </button>

                    {/* Supporting Link */}
                    <div className="mt-5">
                      <a
                        href="https://help.shopify.com/en/manual/products/inventory/transfers-purchase-orders/purchase-orders"
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-slate-600 hover:text-orange-600 hover:underline transition"
                      >
                        Learn more about purchase orders
                      </a>
                    </div>
                  </div>
                </div>
              )
            ) : (
              /* Table Layout if purchase orders exist in the future */
              <div className="overflow-x-auto min-h-60">
                <table className="w-full border-collapse text-left text-sm text-charcoal-navy">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-xs font-medium text-ink whitespace-nowrap">
                      <th className="py-3 px-4">Purchase order</th>
                      <th className="py-3 px-4">Supplier</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Units</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Created</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredOrders.map((po) => {
                      const totalUnits = (po.items || []).reduce((n, i) => n + i.quantity, 0);
                      const receivedUnits = (po.items || []).reduce(
                        (n, i) => n + (i.received_quantity || 0),
                        0
                      );
                      const isPartiallyReceived = po.status === "partially_received";
                      const isReceivable = po.status === "ordered" || isPartiallyReceived;
                      const isCancellable = po.status === "draft" || po.status === "ordered";

                      return (
                        <tr key={po.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 font-medium">{po.po_number}</td>
                          <td className="py-3 px-4 text-slate-600">{po.supplier_name || "—"}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                                STATUS_STYLES[po.status] || STATUS_STYLES.draft
                              }`}
                            >
                              {STATUS_LABELS[po.status] || po.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {isPartiallyReceived ? `${receivedUnits} / ${totalUnits}` : totalUnits}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {money(parseFloat(po.total_cost) || 0)}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-600">
                            {po.created_at ? new Date(po.created_at).toLocaleDateString() : "—"}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {po.status === "draft" && (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(po, "order", `${po.po_number} marked as ordered.`)
                                }
                                className="mr-3 text-xs font-semibold hover:underline cursor-pointer"
                              >
                                Mark ordered
                              </button>
                            )}
                            {isReceivable && (
                              <button
                                type="button"
                                onClick={() => setReceiving(po)}
                                className="mr-3 text-xs font-semibold hover:underline cursor-pointer"
                              >
                                Receive
                              </button>
                            )}
                            {isCancellable && (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(po, "cancel", `${po.po_number} cancelled.`)
                                }
                                className="text-xs font-semibold text-orange-700 hover:underline cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* FOOTER LINK */}
          <div className="mt-8 mb-6 text-center">
            <a
              href="https://help.shopify.com/en/manual/products/inventory/transfers-purchase-orders/purchase-orders"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-slate-600 hover:text-orange-600 hover:underline transition"
            >
              Learn more about managing purchase orders
            </a>
          </div>
        </main>
      </div>

      {isCreateOpen && (
        <CreatePurchaseOrderModal
          variants={variants}
          locations={locations}
          onClose={() => setIsCreateOpen(false)}
          onCreated={() => {
            flash("Purchase order created.");
            loadData();
          }}
        />
      )}
      {receiving && (
        <ReceiveModal
          order={receiving}
          locations={locations}
          onClose={() => setReceiving(null)}
          onDone={(msg) => {
            flash(msg);
            loadData();
          }}
        />
      )}
    </div>
  );
}
