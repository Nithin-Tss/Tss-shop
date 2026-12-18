import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  AlertCircle,
  Check,
  ChevronDown,
  Columns3,
  Eye,
  EyeOff,
  GripVertical,
  Search,
} from "lucide-react";
import AdminSidebar, { AdminHeader, PageIcon } from "@/components/AdminSidebar";
import { apiGet, apiPost } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { useClickOutside } from "@/components/admin/AdminInventoryHelpers";
import Icon from "@/components/Icons";

// Resolution-independent SVG illustration representing inventory transfer between locations
function TransfersIllustration({ className = "h-40 w-48" }) {
  return (
    <svg
      viewBox="0 0 220 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <filter id="hub-shadow" x="15" y="40" width="70" height="70" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#111827" floodOpacity="0.08" />
        </filter>
        <filter
          id="hub-shadow-2"
          x="135"
          y="40"
          width="70"
          height="70"
          filterUnits="userSpaceOnUse"
        >
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#111827" floodOpacity="0.08" />
        </filter>
        <filter id="cargo-shadow" x="80" y="30" width="60" height="60" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#111827" floodOpacity="0.12" />
        </filter>
      </defs>

      {/* Ambient background circle */}
      <circle cx="110" cy="80" r="70" fill="rgba(234,88,12,0.08)" opacity="0.8" />

      {/* Transit dotted pathway */}
      <path
        d="M50 75 C 80 50, 140 50, 170 75"
        stroke="rgba(24,24,27,0.22)"
        strokeWidth="2.5"
        strokeDasharray="5 5"
        strokeLinecap="round"
      />

      {/* Origin Location Hub (Left) */}
      <g filter="url(#hub-shadow)">
        <rect
          x="25"
          y="50"
          width="50"
          height="50"
          rx="10"
          fill="#FFFFFF"
          stroke="rgba(24,24,27,0.12)"
          strokeWidth="1.5"
        />
        <path
          d="M40 78 V64 L50 58 L60 64 V78 H40 Z"
          fill="rgba(234,88,12,0.08)"
          stroke="#111827"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="47" y="70" width="6" height="8" fill="#111827" />
        <circle cx="50" cy="46" r="4" fill="#111827" />
      </g>

      {/* Destination Location Hub (Right) */}
      <g filter="url(#hub-shadow-2)">
        <rect
          x="145"
          y="50"
          width="50"
          height="50"
          rx="10"
          fill="#FFFFFF"
          stroke="rgba(24,24,27,0.12)"
          strokeWidth="1.5"
        />
        <path
          d="M160 78 V64 L170 58 L180 64 V78 H160 Z"
          fill="rgba(234,88,12,0.08)"
          stroke="#111827"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="167" y="70" width="6" height="8" fill="#111827" />
        <circle cx="170" cy="46" r="#111827" fill="#111827" />
      </g>

      {/* Moving Inventory Box (Center cargo in transit) */}
      <g filter="url(#cargo-shadow)">
        {/* Isometric Box */}
        <path d="M96 52 L110 59 L110 75 L96 68 Z" fill="#B08D57" />
        <path d="M110 59 L124 52 L124 68 L110 75 Z" fill="#B08D57" />
        <path d="M110 45 L124 52 L110 59 L96 52 Z" fill="rgba(234,88,12,0.25)" />
        {/* Box tape */}
        <path d="M108 48 L112 50 L112 75 L108 73 Z" fill="rgba(234,88,12,0.25)" opacity="0.9" />
        {/* Forward transit arrow */}
        <path
          d="M102 85 H118 M114 81 L118 85 L114 89"
          stroke="#111827"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

// Modal component for creating an inventory transfer
function CreateTransferModal({ locations, products, onClose, onCreated }) {
  const [sourceId, setSourceId] = useState(locations[0]?.id || "");
  const [destId, setDestId] = useState(locations[1]?.id || "");
  const [items, setItems] = useState([]);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [itemQuantity, setItemQuantity] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Flatten all variants from products
  const allVariants = useMemo(() => {
    const list = [];
    products.forEach((p) => {
      (p.variants || []).forEach((v) => {
        list.push({
          id: v.id,
          productId: p.id,
          title: p.title,
          sku: v.sku,
          price: v.price,
          option: v.title || v.option1 || "Default",
        });
      });
      // Fallback if product has no variants array
      if (!p.variants || p.variants.length === 0) {
        list.push({
          id: p.id,
          productId: p.id,
          title: p.title,
          sku: p.sku || "",
          price: p.price || "0.00",
          option: "Default",
        });
      }
    });
    return list;
  }, [products]);

  // Handle adding an item to the transfer list
  const handleAddItem = () => {
    if (!selectedVariantId) return;
    const variant = allVariants.find((v) => String(v.id) === String(selectedVariantId));
    if (!variant) return;

    const qty = Math.max(1, parseInt(itemQuantity, 10) || 1);
    const existingIndex = items.findIndex((i) => String(i.variant) === String(selectedVariantId));

    if (existingIndex >= 0) {
      setItems((prev) =>
        prev.map((it, idx) => (idx === existingIndex ? { ...it, quantity: it.quantity + qty } : it))
      );
    } else {
      setItems((prev) => [
        ...prev,
        {
          variant: variant.id,
          title: variant.title,
          sku: variant.sku,
          option: variant.option,
          quantity: qty,
        },
      ]);
    }

    setSelectedVariantId("");
    setItemQuantity(1);
    setError("");
  };

  const handleRemoveItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateItemQty = (index, value) => {
    const qty = Math.max(1, parseInt(value, 10) || 1);
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, quantity: qty } : it)));
  };

  // Form submission validation
  const isSameLocation = sourceId && destId && sourceId === destId;
  const isFormValid = sourceId && destId && !isSameLocation && items.length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isFormValid) return;

    setSaving(true);
    setError("");

    const payload = {
      source_location: sourceId,
      destination_location: destId,
      items: items.map((it) => ({
        variant: it.variant,
        quantity: it.quantity,
      })),
    };

    try {
      const res = await apiPost("/api/v1/inventory/transfers/", payload);
      if (res.ok) {
        onCreated(res.data);
        onClose();
      } else {
        setError(res.error || "Failed to create transfer. Please check input values.");
      }
    } catch (err) {
      setError(err?.message || "An unexpected error occurred while communicating with the server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-transfer-title"
        className="w-full max-w-2xl rounded-xl bg-white shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-charcoal-navy">
              <ArrowLeftRight className="h-4 w-4" strokeWidth={2} />
            </div>
            <div>
              <h2 id="create-transfer-title" className="text-base font-semibold text-charcoal-navy">
                Create transfer
              </h2>
              <p className="text-xs text-slate-600">
                Move inventory from one store location to another
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-orange-600 transition cursor-pointer"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[72vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="rounded-lg bg-orange-50 px-4 py-2.5 text-xs text-orange-700 border border-[rgba(234,88,12,0.08)]"
            >
              {error}
            </div>
          )}

          {/* Location Routing Section */}
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Locations
            </h3>

            {locations.length < 2 && (
              <p className="text-xs text-orange-700 bg-orange-50 p-2.5 rounded-lg border border-[rgba(234,88,12,0.08)]">
                Transferring inventory requires at least two registered locations. Please create an
                additional location in Settings → Locations first.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Origin / Source */}
              <div>
                <label
                  htmlFor="transfer-source"
                  className="block text-xs font-medium text-charcoal-navy mb-1.5"
                >
                  Origin (Source location)
                </label>
                <select
                  id="transfer-source"
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs sm:text-sm text-charcoal-navy outline-none focus:border-orange-600 focus:ring-1 focus:ring-orange-600 cursor-pointer"
                >
                  <option value="" disabled>
                    Select origin location
                  </option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} {loc.city ? `(${loc.city})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Destination */}
              <div>
                <label
                  htmlFor="transfer-dest"
                  className="block text-xs font-medium text-charcoal-navy mb-1.5"
                >
                  Destination (Receiving location)
                </label>
                <select
                  id="transfer-dest"
                  value={destId}
                  onChange={(e) => setDestId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs sm:text-sm text-charcoal-navy outline-none focus:border-orange-600 focus:ring-1 focus:ring-orange-600 cursor-pointer"
                >
                  <option value="" disabled>
                    Select destination location
                  </option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} {loc.city ? `(${loc.city})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Same location inline validation */}
            {isSameLocation && (
              <p className="text-xs text-orange-700 flex items-center gap-1.5 font-medium">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                Origin and destination must be different locations.
              </p>
            )}
          </div>

          {/* Add Products Section */}
          <div className="rounded-xl border border-slate-200 p-4 bg-white space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Add Products to Transfer
            </h3>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="flex-1">
                <select
                  value={selectedVariantId}
                  onChange={(e) => setSelectedVariantId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs sm:text-sm text-charcoal-navy outline-none focus:border-orange-600 focus:ring-1 focus:ring-orange-600 cursor-pointer"
                >
                  <option value="">Select a product / variant…</option>
                  {allVariants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} {v.sku ? `(${v.sku})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-24">
                <input
                  type="number"
                  min="1"
                  value={itemQuantity}
                  onChange={(e) => setItemQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs sm:text-sm text-charcoal-navy outline-none focus:border-orange-600 text-center"
                  placeholder="Qty"
                />
              </div>

              <button
                type="button"
                onClick={handleAddItem}
                disabled={!selectedVariantId}
                className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-charcoal-navy hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              >
                Add item
              </button>
            </div>

            {/* Items Table */}
            {items.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                No items added yet. Select a product above to add to this transfer.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3">SKU</th>
                      <th className="py-2.5 px-3 text-center w-24">Quantity</th>
                      <th className="py-2.5 px-3 text-right w-16">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {items.map((it, idx) => (
                      <tr key={it.variant} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-medium text-charcoal-navy">{it.title}</td>
                        <td className="py-2.5 px-3 text-slate-600">{it.sku || "—"}</td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="number"
                            min="1"
                            value={it.quantity}
                            onChange={(e) => handleUpdateItemQty(idx, e.target.value)}
                            className="h-7 w-16 rounded border border-slate-200 bg-white px-1.5 text-center text-xs text-charcoal-navy outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            aria-label={`Remove ${it.title}`}
                            className="text-slate-400 hover:text-orange-700 transition p-1 cursor-pointer"
                          >
                            <Icon name="x" className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-medium text-charcoal-navy hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isFormValid || saving || locations.length < 2}
              className="rounded-lg bg-orange-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-orange-600/90 transition shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? "Creating…" : "Save transfer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const TRANSFER_COLUMNS = [
  { key: "origin", label: "Origin", align: "left" },
  { key: "destination", label: "Destination", align: "left" },
  { key: "status", label: "Status", align: "left" },
  { key: "received", label: "Received", align: "right" },
  { key: "expected_arrival", label: "Expected arrival", align: "left" },
  { key: "linked_purchase_order", label: "Linked purchase order", align: "left" },
  { key: "created", label: "Created", align: "right" },
  { key: "tags", label: "Tags", align: "left" },
];

const DEFAULT_TRANSFER_COLUMN_ORDER = TRANSFER_COLUMNS.map((c) => c.key);
const DEFAULT_TRANSFER_VISIBLE_COLUMNS = ["origin", "destination", "status", "received", "created"];

const TRANSFER_SORT_OPTIONS = [
  { key: "transfer", label: "Transfer" },
  { key: "origin", label: "Origin" },
  { key: "destination", label: "Destination" },
  { key: "status", label: "Status" },
  { key: "expected_arrival", label: "Expected arrival" },
  { key: "created", label: "Created" },
];

function loadTransferPrefs(storeId) {
  const defaults = {
    columnOrder: DEFAULT_TRANSFER_COLUMN_ORDER,
    visibleColumns: DEFAULT_TRANSFER_VISIBLE_COLUMNS,
    sortField: "created",
    sortDirection: "desc",
  };
  try {
    const raw = window.localStorage.getItem(`tss_transfers_table_prefs_${storeId || "default"}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const validCols = new Set(DEFAULT_TRANSFER_COLUMN_ORDER);
    const validSort = new Set(TRANSFER_SORT_OPTIONS.map((o) => o.key));

    const savedOrder = Array.isArray(parsed.columnOrder)
      ? parsed.columnOrder.filter((k) => validCols.has(k))
      : [];
    const missingOrder = DEFAULT_TRANSFER_COLUMN_ORDER.filter((k) => !savedOrder.includes(k));
    const columnOrder = [...savedOrder, ...missingOrder];

    const visibleColumns = Array.isArray(parsed.visibleColumns)
      ? parsed.visibleColumns.filter((k) => validCols.has(k))
      : DEFAULT_TRANSFER_VISIBLE_COLUMNS;

    const sortField = validSort.has(parsed.sortField) ? parsed.sortField : "created";
    const sortDirection = parsed.sortDirection === "asc" ? "asc" : "desc";
    return { columnOrder, visibleColumns, sortField, sortDirection };
  } catch {
    return defaults;
  }
}

function saveTransferPrefs(storeId, prefs) {
  try {
    window.localStorage.setItem(
      `tss_transfers_table_prefs_${storeId || "default"}`,
      JSON.stringify(prefs)
    );
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export default function AdminTransfers() {
  const storeId = getSession()?.storeId || "default";
  const [transfers, setTransfers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [notice, setNotice] = useState("");

  const initialPrefs = useMemo(() => loadTransferPrefs(storeId), [storeId]);
  const [savedPrefs, setSavedPrefs] = useState(initialPrefs);
  const [columnOrder, setColumnOrder] = useState(initialPrefs.columnOrder);
  const [visibleColumns, setVisibleColumns] = useState(initialPrefs.visibleColumns);
  const [sortField, setSortField] = useState(initialPrefs.sortField);
  const [sortDirection, setSortDirection] = useState(initialPrefs.sortDirection);

  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const [sortSubmenuOpen, setSortSubmenuOpen] = useState(false);
  const [draggedColumnKey, setDraggedColumnKey] = useState(null);
  const [dragOverColumnKey, setDragOverColumnKey] = useState(null);

  const columnsMenuRef = useRef(null);
  useClickOutside(
    columnsMenuRef,
    useCallback(() => {
      setColumnsMenuOpen(false);
      setSortSubmenuOpen(false);
    }, [])
  );

  const hasUnsavedPrefs = useMemo(
    () =>
      JSON.stringify({ columnOrder, visibleColumns, sortField, sortDirection }) !==
      JSON.stringify(savedPrefs),
    [columnOrder, visibleColumns, sortField, sortDirection, savedPrefs]
  );

  const visibleColumnSet = useMemo(() => new Set(visibleColumns), [visibleColumns]);
  const columnMetaMap = useMemo(() => new Map(TRANSFER_COLUMNS.map((col) => [col.key, col])), []);
  const visibleOrderedColumns = useMemo(
    () =>
      columnOrder
        .filter((key) => visibleColumnSet.has(key))
        .map((key) => columnMetaMap.get(key))
        .filter(Boolean),
    [columnOrder, visibleColumnSet, columnMetaMap]
  );

  const activeSortLabel =
    TRANSFER_SORT_OPTIONS.find((opt) => opt.key === sortField)?.label || "Created";

  const toggleColumnVisibility = (key) => {
    setVisibleColumns((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleColumnDrop = (targetKey) => {
    if (!draggedColumnKey || draggedColumnKey === targetKey) {
      setDraggedColumnKey(null);
      setDragOverColumnKey(null);
      return;
    }
    setColumnOrder((prev) => {
      const next = prev.filter((k) => k !== draggedColumnKey);
      const targetIndex = next.indexOf(targetKey);
      if (targetIndex === -1) return prev;
      next.splice(targetIndex, 0, draggedColumnKey);
      return next;
    });
    setDraggedColumnKey(null);
    setDragOverColumnKey(null);
  };

  const handleSelectSortField = (fieldKey) => {
    setSortField(fieldKey);
    setSortSubmenuOpen(false);
  };

  const handleSelectSortDirection = (dir) => {
    setSortDirection(dir);
    setSortSubmenuOpen(false);
  };

  const resetTablePrefs = () => {
    setColumnOrder(DEFAULT_TRANSFER_COLUMN_ORDER);
    setVisibleColumns(DEFAULT_TRANSFER_VISIBLE_COLUMNS);
    setSortField("created");
    setSortDirection("desc");
  };

  const handleSaveTablePrefs = () => {
    const nextPrefs = { columnOrder, visibleColumns, sortField, sortDirection };
    saveTransferPrefs(storeId, nextPrefs);
    setSavedPrefs(nextPrefs);
    flash("Saved transfers view.");
  };

  const flash = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 4500);
  };

  // Load transfers, locations, and products dynamically from existing APIs
  // `loading` starts true, so refreshes after an action update in place without a spinner flash
  const loadData = async () => {
    try {
      const [transfersRes, locationsRes, productsRes] = await Promise.all([
        apiGet("/api/v1/inventory/transfers/"),
        apiGet("/api/v1/inventory/locations/"),
        apiGet("/api/v1/catalog/products/"),
      ]);

      if (transfersRes.ok) {
        const list = Array.isArray(transfersRes.data)
          ? transfersRes.data
          : transfersRes.data?.results || [];
        setTransfers(list);
      }

      if (locationsRes.ok) {
        const locs = Array.isArray(locationsRes.data)
          ? locationsRes.data
          : locationsRes.data?.results || [];
        setLocations(locs);
      }

      if (productsRes.ok) {
        const prods = Array.isArray(productsRes.data)
          ? productsRes.data
          : productsRes.data?.results || [];
        setProducts(prods);
      }
    } catch {
      // Graceful fallback: maintain empty state without crashing
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Initial fetch on mount; state is only set after the awaited requests resolve
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, []);

  // Complete a pending transfer
  const handleComplete = async (transferId) => {
    const res = await apiPost(`/api/v1/inventory/transfers/${transferId}/complete/`);
    if (res.ok) {
      flash("Transfer completed and inventory updated.");
      loadData();
    } else {
      flash(res.error || "Could not complete transfer.");
    }
  };

  // Cancel a transfer
  const handleCancel = async (transferId) => {
    const res = await apiPost(`/api/v1/inventory/transfers/${transferId}/cancel/`);
    if (res.ok) {
      flash("Transfer cancelled.");
      loadData();
    } else {
      flash(res.error || "Could not cancel transfer.");
    }
  };

  // Location map for fast lookup
  const locationMap = useMemo(() => {
    const map = new Map();
    locations.forEach((loc) => map.set(String(loc.id), loc.name));
    return map;
  }, [locations]);

  // Filter and sort transfers
  const filteredTransfers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = transfers.filter((t) => {
      if (filterStatus !== "all" && (t.status || "").toLowerCase() !== filterStatus) {
        return false;
      }
      if (!q) return true;
      const originName = locationMap.get(String(t.source_location)) || "";
      const destName = locationMap.get(String(t.destination_location)) || "";
      const num = String(t.transfer_number || t.id || "");
      return (
        num.toLowerCase().includes(q) ||
        originName.toLowerCase().includes(q) ||
        destName.toLowerCase().includes(q)
      );
    });

    const dir = sortDirection === "asc" ? 1 : -1;
    const isDateSort = sortField === "created" || sortField === "expected_arrival";
    const getSortValue = (t) => {
      if (sortField === "transfer") return String(t.transfer_number || t.id || "");
      if (sortField === "origin") return locationMap.get(String(t.source_location)) || "";
      if (sortField === "destination") return locationMap.get(String(t.destination_location)) || "";
      if (sortField === "status") return t.status || "";
      if (sortField === "expected_arrival") {
        return t.expected_arrival ? new Date(t.expected_arrival).getTime() || 0 : 0;
      }
      return t.created_at ? new Date(t.created_at).getTime() || 0 : 0;
    };

    return [...filtered].sort((a, b) => {
      const av = getSortValue(a);
      const bv = getSortValue(b);
      let cmp;
      if (isDateSort) {
        cmp = av - bv;
      } else {
        const as = String(av).trim();
        const bs = String(bv).trim();
        if (!as && bs) return 1;
        if (as && !bs) return -1;
        cmp = as.localeCompare(bs, undefined, { numeric: true, sensitivity: "base" });
      }
      if (cmp !== 0) return cmp * dir;
      return String(a.transfer_number || a.id || "").localeCompare(
        String(b.transfer_number || b.id || ""),
        undefined,
        { numeric: true, sensitivity: "base" }
      );
    });
  }, [transfers, searchQuery, filterStatus, locationMap, sortField, sortDirection]);

  return (
    <div className="min-h-screen bg-white text-charcoal-navy">
      <AdminHeader />

      {/* BODY LAYOUT */}
      <div className="flex min-h-[calc(100vh-56px)] md:min-h-screen">
        {/* SIDEBAR */}
        <AdminSidebar />

        {/* MAIN CONTENT AREA */}
        <main className="min-w-0 flex-1 bg-slate-100 px-4 sm:px-8 py-6 max-w-full overflow-x-hidden">
          {/* TITLE & HEADER ACTIONS */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h1 className="flex items-center gap-2.5 text-[20px] sm:text-[22px] font-bold text-charcoal-navy">
              <PageIcon name="transfers" />
              Transfers
            </h1>

            {transfers.length > 0 && (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="flex items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-2xs hover:bg-orange-600/90 transition cursor-pointer"
              >
                Create transfer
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
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-visible">
            {/* FULL-WIDTH SEARCH & FILTER TOOLBAR */}
            <div className="flex items-center justify-between border-b border-slate-200 px-3 sm:px-4 py-2.5 bg-white">
              {/* Left: View Filter (All ⇅) + Search input */}
              <div className="flex items-center gap-2 flex-1 max-w-xl">
                {/* View dropdown: All ⇅ matching Shopify layout */}
                <div className="relative">
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    aria-label="Filter transfers"
                    className="h-9 appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-7 text-xs sm:text-sm font-medium text-charcoal-navy outline-none hover:bg-slate-100 cursor-pointer transition"
                  >
                    <option value="all">All</option>
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 flex flex-col text-[7px] text-slate-600 leading-1.5">
                    ▲▼
                  </span>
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

              {/* Right: Save button (when dirty) + Compact column & sort settings */}
              <div className="flex items-center gap-2 shrink-0 ml-2">
                {hasUnsavedPrefs && (
                  <button
                    type="button"
                    onClick={handleSaveTablePrefs}
                    className="flex h-8 items-center rounded-lg bg-charcoal-navy px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-charcoal-navy/90 cursor-pointer"
                  >
                    Save
                  </button>
                )}

                <div className="relative" ref={columnsMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setColumnsMenuOpen((prev) => !prev);
                      setSortSubmenuOpen(false);
                    }}
                    aria-expanded={columnsMenuOpen}
                    aria-haspopup="menu"
                    title="Table columns & sort"
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                      columnsMenuOpen
                        ? "border-orange-600 bg-slate-50 text-charcoal-navy"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Columns3 className="h-4 w-4" strokeWidth={1.8} />
                  </button>

                  {columnsMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Table column and sort settings"
                      className="absolute right-0 top-full z-40 mt-1.5 w-64 max-w-[calc(100vw-2rem)] overflow-visible rounded-xl border border-slate-200 bg-white py-2 shadow-lg"
                    >
                      {/* Section A: Sort by */}
                      <div className="relative px-3 pb-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-charcoal-navy">
                            <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.8} />
                            Sort by
                          </span>

                          <button
                            type="button"
                            onClick={() => setSortSubmenuOpen((prev) => !prev)}
                            aria-expanded={sortSubmenuOpen}
                            aria-haspopup="menu"
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                              sortSubmenuOpen
                                ? "border-orange-600 bg-slate-50 text-charcoal-navy"
                                : "border-slate-200 bg-white text-charcoal-navy hover:bg-slate-50"
                            }`}
                          >
                            <span className="max-w-28 truncate">{activeSortLabel}</span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
                                sortSubmenuOpen ? "rotate-180" : ""
                              }`}
                              strokeWidth={1.8}
                            />
                          </button>
                        </div>

                        {/* Secondary Sort Dropdown */}
                        {sortSubmenuOpen && (
                          <div
                            role="menu"
                            aria-label="Sort by options"
                            className="thin-scrollbar absolute right-0 top-full z-50 mt-1.5 w-48 max-w-[calc(100vw-2rem)] max-h-[min(22rem,65vh)] overflow-x-hidden overflow-y-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl sm:right-full sm:top-0 sm:mr-1.5 sm:mt-0"
                          >
                            <div className="space-y-0.5 px-1.5">
                              {TRANSFER_SORT_OPTIONS.map((opt) => {
                                const active = sortField === opt.key;
                                return (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => handleSelectSortField(opt.key)}
                                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                                      active
                                        ? "bg-slate-100 font-semibold text-charcoal-navy"
                                        : "text-slate-700 hover:bg-slate-50"
                                    }`}
                                  >
                                    <span className="truncate">{opt.label}</span>
                                    {active && (
                                      <Check
                                        className="h-3.5 w-3.5 shrink-0 text-orange-600"
                                        strokeWidth={2.2}
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="my-1.5 border-t border-slate-200" />

                            <div className="space-y-0.5 px-1.5">
                              <button
                                type="button"
                                onClick={() => handleSelectSortDirection("asc")}
                                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                                  sortDirection === "asc"
                                    ? "bg-slate-100 font-semibold text-charcoal-navy"
                                    : "text-slate-700 hover:bg-slate-50"
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <ArrowUp
                                    className="h-3.5 w-3.5 text-slate-500"
                                    strokeWidth={1.8}
                                  />
                                  Oldest first
                                </span>
                                {sortDirection === "asc" && (
                                  <Check
                                    className="h-3.5 w-3.5 shrink-0 text-orange-600"
                                    strokeWidth={2.2}
                                  />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSelectSortDirection("desc")}
                                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                                  sortDirection === "desc"
                                    ? "bg-slate-100 font-semibold text-charcoal-navy"
                                    : "text-slate-700 hover:bg-slate-50"
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <ArrowDown
                                    className="h-3.5 w-3.5 text-slate-500"
                                    strokeWidth={1.8}
                                  />
                                  Newest first
                                </span>
                                {sortDirection === "desc" && (
                                  <Check
                                    className="h-3.5 w-3.5 shrink-0 text-orange-600"
                                    strokeWidth={2.2}
                                  />
                                )}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="my-1 border-t border-slate-200" />

                      {/* Section B: Columns */}
                      <div className="px-2 pt-1">
                        <div className="flex items-center justify-between px-2 py-1">
                          <span className="text-[11px] font-semibold text-slate-500">Columns</span>
                          <button
                            type="button"
                            onClick={resetTablePrefs}
                            className="text-[11px] font-medium text-orange-600 hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>

                        <div className="thin-scrollbar max-h-[min(20rem,50vh)] overflow-x-hidden overflow-y-auto">
                          <div className="space-y-0.5">
                            {columnOrder.map((key) => {
                              const col = columnMetaMap.get(key);
                              if (!col) return null;
                              const isVisible = visibleColumnSet.has(key);
                              const isDragging = draggedColumnKey === key;
                              const isDragOver =
                                dragOverColumnKey === key && draggedColumnKey !== key;

                              return (
                                <div
                                  key={key}
                                  draggable
                                  onDragStart={(e) => {
                                    setDraggedColumnKey(key);
                                    e.dataTransfer.effectAllowed = "move";
                                    e.dataTransfer.setData("text/plain", key);
                                  }}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    if (dragOverColumnKey !== key) setDragOverColumnKey(key);
                                  }}
                                  onDragLeave={() => {
                                    if (dragOverColumnKey === key) setDragOverColumnKey(null);
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    handleColumnDrop(key);
                                  }}
                                  onDragEnd={() => {
                                    setDraggedColumnKey(null);
                                    setDragOverColumnKey(null);
                                  }}
                                  className={`flex items-center justify-between rounded-md border px-2 py-1 text-xs transition ${
                                    isDragOver
                                      ? "border-orange-600 bg-orange-600/5"
                                      : "border-transparent hover:bg-slate-50"
                                  } ${isDragging ? "opacity-50" : ""}`}
                                >
                                  <div className="flex flex-1 items-center gap-1.5 min-w-0 pr-2">
                                    <span
                                      className="shrink-0 cursor-grab text-slate-400 hover:text-slate-600 active:cursor-grabbing"
                                      title="Drag to reorder column"
                                    >
                                      <GripVertical className="h-3.5 w-3.5" />
                                    </span>
                                    <span
                                      className={`truncate ${
                                        isVisible
                                          ? "font-medium text-charcoal-navy"
                                          : "text-slate-400"
                                      }`}
                                    >
                                      {col.label}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => toggleColumnVisibility(key)}
                                    aria-label={`${isVisible ? "Hide" : "Show"} ${col.label} column`}
                                    title={isVisible ? `Hide ${col.label}` : `Show ${col.label}`}
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded transition cursor-pointer ${
                                      isVisible
                                        ? "text-charcoal-navy hover:bg-slate-200"
                                        : "text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                                    }`}
                                  >
                                    {isVisible ? (
                                      <Eye className="h-3.5 w-3.5" strokeWidth={1.8} />
                                    ) : (
                                      <EyeOff className="h-3.5 w-3.5" strokeWidth={1.8} />
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* CONTENT AREA: EMPTY STATE OR DATA TABLE */}
            {loading ? (
              <div className="py-20 text-center text-sm text-slate-500">Loading transfers…</div>
            ) : filteredTransfers.length === 0 ? (
              searchQuery || filterStatus !== "all" ? (
                /* Search / Filter yields no items */
                <div className="py-20 text-center px-4">
                  <div className="mx-auto flex max-w-sm flex-col items-center justify-center">
                    <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-charcoal-navy">
                      <PageIcon name="transfers" />
                    </span>
                    <p className="font-semibold text-base text-charcoal-navy">
                      No matching transfers found
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {searchQuery
                        ? `No transfers match "${searchQuery}".`
                        : "No transfers match the selected filter."}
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
                      <TransfersIllustration className="h-36 w-44 sm:h-40 sm:w-48" />
                    </div>

                    {/* Heading */}
                    <h2 className="text-[17px] sm:text-[18px] font-semibold text-charcoal-navy mb-2">
                      Move inventory between locations
                    </h2>

                    {/* Supporting Text */}
                    <p className="text-sm text-slate-500 max-w-sm leading-relaxed mb-6">
                      Move and track inventory between your business locations.
                    </p>

                    {/* Primary Button */}
                    <button
                      type="button"
                      onClick={() => setIsCreateOpen(true)}
                      className="inline-flex items-center justify-center rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600/90 transition shadow-xs cursor-pointer active:scale-[0.98]"
                    >
                      Create transfer
                    </button>

                    {/* Supporting Link */}
                    <div className="mt-5">
                      <a
                        href="https://help.shopify.com/en/manual/products/inventory/transfers-purchase-orders/transfers"
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-slate-600 hover:text-orange-600 hover:underline transition"
                      >
                        Learn more about transfers
                      </a>
                    </div>
                  </div>
                </div>
              )
            ) : (
              /* Data Table when transfers exist */
              <div className="overflow-x-auto min-h-60">
                <table className="w-full border-collapse text-left text-sm text-charcoal-navy">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-xs font-medium text-ink whitespace-nowrap">
                      <th className="py-3 px-4">Transfer</th>
                      {visibleOrderedColumns.map((col) => (
                        <th
                          key={col.key}
                          className={`py-3 px-4 ${col.align === "right" ? "text-right" : ""}`}
                        >
                          {col.label}
                        </th>
                      ))}
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredTransfers.map((t) => {
                      const originName =
                        locationMap.get(String(t.source_location)) || "Origin location";
                      const destName =
                        locationMap.get(String(t.destination_location)) || "Destination location";
                      const itemsCount = (t.items || []).reduce(
                        (sum, it) => sum + (it.quantity || 1),
                        0
                      );
                      const receivedCount = (t.items || []).reduce(
                        (sum, it) => sum + (it.received_quantity || 0),
                        0
                      );
                      const isPending = (t.status || "").toLowerCase() === "pending";

                      const renderTransferCell = (col) => {
                        if (col.key === "origin") {
                          return (
                            <td key={col.key} className="py-3 px-4 text-slate-600">
                              {originName}
                            </td>
                          );
                        }
                        if (col.key === "destination") {
                          return (
                            <td key={col.key} className="py-3 px-4 text-slate-600">
                              {destName}
                            </td>
                          );
                        }
                        if (col.key === "status") {
                          return (
                            <td key={col.key} className="py-3 px-4">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                  t.status === "completed"
                                    ? "bg-[rgba(24,24,27,0.06)] text-[#111827]"
                                    : t.status === "cancelled"
                                      ? "bg-orange-50 text-orange-700"
                                      : "bg-slate-100 text-ink"
                                }`}
                              >
                                {t.status
                                  ? t.status.charAt(0).toUpperCase() + t.status.slice(1)
                                  : "Pending"}
                              </span>
                            </td>
                          );
                        }
                        if (col.key === "received") {
                          return (
                            <td
                              key={col.key}
                              className="py-3 px-4 text-right text-slate-600 font-medium"
                            >
                              {receivedCount} of {itemsCount}
                            </td>
                          );
                        }
                        if (col.key === "expected_arrival") {
                          return (
                            <td key={col.key} className="py-3 px-4 text-slate-600">
                              {t.expected_arrival
                                ? new Date(t.expected_arrival).toLocaleDateString()
                                : "—"}
                            </td>
                          );
                        }
                        if (col.key === "linked_purchase_order") {
                          return (
                            <td key={col.key} className="py-3 px-4 text-slate-600">
                              {t.linked_purchase_order || "—"}
                            </td>
                          );
                        }
                        if (col.key === "created") {
                          return (
                            <td
                              key={col.key}
                              className="py-3 px-4 text-right text-xs text-slate-500"
                            >
                              {t.created_at ? new Date(t.created_at).toLocaleDateString() : "—"}
                            </td>
                          );
                        }
                        if (col.key === "tags") {
                          return (
                            <td key={col.key} className="py-3 px-4 text-slate-600">
                              {Array.isArray(t.tags) && t.tags.length ? t.tags.join(", ") : "—"}
                            </td>
                          );
                        }
                        return null;
                      };

                      return (
                        <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4 font-medium text-charcoal-navy">
                            {t.transfer_number || `#T-${t.id}`}
                          </td>
                          {visibleOrderedColumns.map((col) => renderTransferCell(col))}
                          <td className="py-3 px-4 text-right">
                            {isPending && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleComplete(t.id)}
                                  className="rounded px-2 py-1 text-xs font-medium text-[#111827] hover:bg-[rgba(24,24,27,0.06)] transition cursor-pointer"
                                  title="Mark as received and update stock"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCancel(t.id)}
                                  className="rounded px-2 py-1 text-xs font-medium text-orange-700 hover:bg-orange-50 transition cursor-pointer"
                                  title="Cancel this transfer"
                                >
                                  Cancel
                                </button>
                              </div>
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
              href="https://help.shopify.com/en/manual/products/inventory/transfers-purchase-orders/transfers"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-slate-600 hover:text-orange-600 hover:underline transition"
            >
              Learn more about managing inventory transfers
            </a>
          </div>
        </main>
      </div>

      {/* CREATE TRANSFER MODAL */}
      {isCreateOpen && (
        <CreateTransferModal
          locations={locations}
          products={products}
          onClose={() => setIsCreateOpen(false)}
          onCreated={() => {
            flash("Transfer created successfully.");
            loadData();
          }}
        />
      )}
    </div>
  );
}
