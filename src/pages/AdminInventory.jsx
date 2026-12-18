import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckSquare,
  ChevronDown,
  Columns3,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  Search,
  Upload,
} from "lucide-react";
import AdminSidebar, { AdminHeader, PageIcon } from "@/components/AdminSidebar";
import { apiGet, apiPost } from "@/lib/api";
import { getSession, useCan } from "@/lib/auth";
import Icon from "@/components/Icons";
import { ProductThumbnail } from "@/components/admin/AdminInventoryProductThumbnail";
import { AdjustPopover } from "@/components/admin/AdminInventoryAdjustPopover";
import { BreakdownPopover } from "@/components/admin/AdminInventoryBreakdownPopover";
import { HistoryModal } from "@/components/admin/AdminInventoryHistoryModal";
import { ImportModal } from "@/components/admin/AdminInventoryImportModal";
import { StockCountsModal } from "@/components/admin/AdminInventoryStockCountsModal";
import {
  listOf,
  errorText,
  buildRows,
  INVENTORY_COLUMNS,
  INVENTORY_SORT_OPTIONS,
  DEFAULT_COLUMN_ORDER,
  DEFAULT_VISIBLE_COLUMNS,
  sortInventoryRows,
  loadInventoryPrefs,
  saveInventoryPrefs,
  useClickOutside,
} from "@/components/admin/AdminInventoryHelpers";

const PAGE_SIZES = [25, 50, 100];

export default function InventoryPage() {
  const canManage = useCan("inventory.manage");
  const storeId = getSession()?.storeId || "default";

  // One row per stock record, always read from the server (the one inventory table)
  const [items, setItems] = useState([]);
  // True until the first fetch finishes, so the empty state doesn't flash while loading
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [filterTab, setFilterTab] = useState("all"); // 'all' | 'in_stock' | 'out_of_stock' | 'low_stock' | 'committed' | 'unavailable'
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isStockCountsOpen, setIsStockCountsOpen] = useState(false);
  const [locationsList, setLocationsList] = useState([]);
  const [notice, setNotice] = useState("");

  // The row whose popup is open: { id, kind: "available" | "onhand" | "unavailable" | "committed" }
  const [popover, setPopover] = useState(null);
  const [historyItem, setHistoryItem] = useState(null);

  const [pageSize, setPageSize] = useState(PAGE_SIZES[1]);

  const initialPrefs = useMemo(() => loadInventoryPrefs(storeId), [storeId]);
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
  const columnMetaMap = useMemo(() => new Map(INVENTORY_COLUMNS.map((col) => [col.key, col])), []);
  const visibleOrderedColumns = useMemo(
    () =>
      columnOrder
        .filter((key) => visibleColumnSet.has(key))
        .map((key) => columnMetaMap.get(key))
        .filter(Boolean),
    [columnOrder, visibleColumnSet, columnMetaMap]
  );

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
    setCurrentPage(1);
    setSortSubmenuOpen(false);
  };

  const handleSelectSortDirection = (dir) => {
    setSortDirection(dir);
    setCurrentPage(1);
    setSortSubmenuOpen(false);
  };

  const activeSortLabel =
    INVENTORY_SORT_OPTIONS.find((opt) => opt.key === sortField)?.label || "Product";

  const resetTablePrefs = () => {
    setColumnOrder(DEFAULT_COLUMN_ORDER);
    setVisibleColumns(DEFAULT_VISIBLE_COLUMNS);
    setSortField("product");
    setSortDirection("asc");
    setCurrentPage(1);
  };

  const handleSaveTablePrefs = () => {
    const nextPrefs = { columnOrder, visibleColumns, sortField, sortDirection };
    saveInventoryPrefs(storeId, nextPrefs);
    setSavedPrefs(nextPrefs);
    flash("Saved inventory view.");
  };

  const flash = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 3500);
  };

  // Load (or reload) the stock: after any change, and when you come back to this tab
  const refresh = useCallback(async () => {
    const [stock, products, locations] = await Promise.all([
      apiGet("/api/v1/inventory/items/"),
      apiGet("/api/v1/catalog/products/"),
      apiGet("/api/v1/inventory/locations/"),
    ]);
    if (!stock.ok) {
      setNotice(`Couldn't load stock: ${stock.error}`);
      setLoading(false);
      return;
    }
    const locs = listOf(locations);
    setLocationsList(locs);
    setItems(buildRows(listOf(stock), listOf(products), locs));
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const onFocus = () => document.visibilityState === "visible" && refresh();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh, storeId]);

  // Change Available / On hand through the server; returns an error message, or "" when it worked
  const saveStock = async (item, payload, label) => {
    if (!item.location) return "Add a location first, then adjust this stock.";
    const base = {
      variant: item.variant,
      location: item.location,
      reason: payload.reason,
      note: payload.note,
    };
    const res =
      "available" in payload
        ? await apiPost("/api/v1/inventory/items/set/", { ...base, available: payload.available })
        : await apiPost("/api/v1/inventory/items/adjust/", { ...base, delta: payload.delta });
    if (!res.ok) return errorText(res);
    await refresh();
    flash(`Updated ${label} quantity.`);
    return "";
  };

  // Set stock aside (damaged, ...) or put it back
  const saveUnavailable = async (item, { quantity, reason, release }) => {
    if (!item.location) return "Add a location first, then adjust this stock.";
    const res = await apiPost("/api/v1/inventory/items/unavailable/", {
      variant: item.variant,
      location: item.location,
      quantity,
      reason,
      release,
    });
    if (!res.ok) return errorText(res);
    await refresh();
    flash(release ? "Put the stock back to available." : "Set the stock aside as unavailable.");
    return "";
  };

  // Import a file: products already in the store (same SKU) get their Available set, new ones
  // are created. Both go through the server, so the history records them.
  const handleImportSuccess = async (importedProducts) => {
    setCurrentPage(1);
    const bySku = new Map(items.filter((i) => i.sku).map((i) => [i.sku.toLowerCase(), i]));
    const fresh = [];
    let updated = 0;
    let failed = 0;

    for (const p of importedProducts) {
      const row = bySku.get((p.sku || "").toLowerCase());
      if (!row) {
        fresh.push({ title: p.title, sku: p.sku, quantity: p.available, status: "active" });
        continue;
      }
      const res = row.location
        ? await apiPost("/api/v1/inventory/items/set/", {
            variant: row.variant,
            location: row.location,
            available: Math.max(0, Math.round(p.available)),
            reason: "import",
            note: "Imported from file",
          })
        : { ok: false };
      if (res.ok) updated += 1;
      else failed += 1;
    }

    let created = 0;
    for (let i = 0; i < fresh.length; i += 500) {
      const res = await apiPost("/api/v1/catalog/products/bulk/", {
        products: fresh.slice(i, i + 500),
      });
      if (res.ok) created += res.data?.created || 0;
      else failed += fresh.slice(i, i + 500).length;
    }

    await refresh();
    const parts = [];
    if (created) parts.push(`${created} new product${created === 1 ? "" : "s"}`);
    if (updated) parts.push(`${updated} updated`);
    flash(
      `${parts.length ? `Imported ${parts.join(", ")}.` : "Nothing was imported."}${
        failed ? ` ${failed} could not be imported.` : ""
      }`
    );
  };

  // Filter items by search query & tab
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterTab === "in_stock" && (item.available || 0) <= 0) return false;
      if (filterTab === "out_of_stock" && (item.available || 0) > 0) return false;
      if (filterTab === "low_stock" && ((item.available || 0) <= 0 || (item.available || 0) > 5))
        return false;
      if (filterTab === "committed" && (item.committed || 0) <= 0) return false;
      if (filterTab === "unavailable" && (item.unavailable || 0) <= 0) return false;

      if (!q) return true;
      return (
        item.title?.toLowerCase().includes(q) ||
        item.sku?.toLowerCase().includes(q) ||
        String(item.product || "")
          .toLowerCase()
          .includes(q)
      );
    });
  }, [items, searchQuery, filterTab]);

  const sortedItems = useMemo(
    () => sortInventoryRows(filteredItems, sortField, sortDirection),
    [filteredItems, sortField, sortDirection]
  );

  // Pagination calculation
  const totalItems = sortedItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const pageItems = sortedItems.slice(startIndex, startIndex + pageSize);

  // Selection handlers
  const allOnPageSelected =
    pageItems.length > 0 && pageItems.every((item) => selectedIds.has(item.id));

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        pageItems.forEach((i) => next.delete(i.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        pageItems.forEach((i) => next.add(i.id));
        return next;
      });
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Export current inventory table as CSV
  const handleExport = () => {
    if (!sortedItems.length) return;
    const exportCols = visibleOrderedColumns;
    const headers = ["Product Name", ...exportCols.map((c) => c.label)];

    const rows = sortedItems.map((item) => {
      const onHand = (item.available || 0) + (item.committed || 0) + (item.unavailable || 0);
      const colValues = exportCols.map((c) => {
        if (c.key === "sku") return `"${(item.sku || "").replace(/"/g, '""')}"`;
        if (c.key === "bin_name") {
          return `"${String(item.binName || item.bin_name || "").replace(/"/g, '""')}"`;
        }
        if (c.key === "on_hand") return onHand;
        return item[c.key] ?? 0;
      });
      return [`"${(item.title || "").replace(/"/g, '""')}"`, ...colValues].join(",");
    });

    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `inventory_export_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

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
          {/* TITLE & ACTIONS */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="flex items-center gap-2.5 text-[20px] sm:text-[22px] font-bold text-charcoal-navy">
              <PageIcon name="inventory" />
              Inventory
            </h1>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsStockCountsOpen(true)}
                className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-medium text-charcoal-navy shadow-2xs hover:bg-slate-100 transition cursor-pointer"
              >
                <CheckSquare className="h-4 w-4 text-slate-600" strokeWidth={1.8} />
                Stock counts
              </button>

              <button
                type="button"
                onClick={handleExport}
                disabled={items.length === 0}
                className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-medium text-charcoal-navy shadow-2xs hover:bg-slate-100 disabled:opacity-50 transition cursor-pointer"
              >
                <Download className="h-4 w-4 text-slate-600" strokeWidth={1.8} />
                Export
              </button>

              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-medium text-charcoal-navy shadow-2xs hover:bg-slate-100 transition cursor-pointer"
              >
                <Upload className="h-4 w-4 text-slate-600" strokeWidth={1.8} />
                Import
              </button>
            </div>
          </div>

          {/* SUCCESS NOTIFICATION */}
          {notice && (
            <div className="mb-4 flex items-center justify-between rounded-lg bg-slate-100 px-4 py-2.5 text-sm text-ink">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice("")}
                className="text-xs font-semibold hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* INVENTORY TABLE CARD */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-visible">
            {/* TOOLBAR */}
            <div className="flex items-center justify-between border-b border-slate-200 px-3 sm:px-4 py-2.5 bg-white">
              {/* Left: View Filter (All ⇅) + Search input */}
              <div className="flex items-center gap-2 flex-1 max-w-xl">
                {/* View dropdown: All ⇅ matching screenshot */}
                <div className="relative">
                  <select
                    value={filterTab}
                    onChange={(e) => {
                      setFilterTab(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="h-9 appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-7 text-xs sm:text-sm font-medium text-charcoal-navy outline-none hover:bg-slate-100 cursor-pointer"
                  >
                    <option value="all">All</option>
                    <option value="in_stock">In stock</option>
                    <option value="out_of_stock">Out of stock</option>
                    <option value="low_stock">Low stock (≤ 5)</option>
                    <option value="committed">Committed</option>
                    <option value="unavailable">Unavailable</option>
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
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search and filter"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-xs sm:text-sm text-charcoal-navy placeholder:text-slate-400 outline-none focus:border-orange-600 focus:ring-1 focus:ring-orange-600"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setCurrentPage(1);
                      }}
                      aria-label="Clear search"
                      className="absolute right-2.5 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <Icon name="x" className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Right: Save button (when dirty) + Compact table column & sort settings */}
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
                      {/* Top section: Sort by */}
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
                            <span className="max-w-24 truncate">{activeSortLabel}</span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
                                sortSubmenuOpen ? "rotate-180" : ""
                              }`}
                              strokeWidth={1.8}
                            />
                          </button>
                        </div>

                        {/* Floating Sorting Submenu */}
                        {sortSubmenuOpen && (
                          <div
                            role="menu"
                            aria-label="Sort by options"
                            className="thin-scrollbar absolute right-0 top-full z-50 mt-1.5 w-52 max-w-[calc(100vw-2rem)] max-h-[min(22rem,65vh)] overflow-x-hidden overflow-y-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl sm:right-full sm:top-0 sm:mr-1.5 sm:mt-0"
                          >
                            <div className="space-y-0.5 px-1.5">
                              {INVENTORY_SORT_OPTIONS.map((opt) => {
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
                                  Ascending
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
                                  Descending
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

                      {/* Second section: Columns */}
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
                          <div className="flex items-center justify-between rounded-md px-2 py-1 text-xs text-slate-500">
                            <span className="font-medium text-charcoal-navy">Product</span>
                            <span className="text-[11px] text-slate-400">Primary</span>
                          </div>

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

            {/* SELECTION BAR */}
            {selectedIds.size > 0 && (
              <div className="flex items-center justify-between border-b border-slate-200 bg-[rgba(24,24,27,0.06)] px-5 py-2 text-xs font-medium text-charcoal-navy">
                <span>{selectedIds.size} selected</span>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-slate-500 hover:underline"
                >
                  Clear selection
                </button>
              </div>
            )}

            {/* INVENTORY TABLE STRUCTURE */}
            {loading ? (
              <div
                className="overflow-x-auto min-h-75"
                aria-busy="true"
                aria-label="Loading inventory"
              >
                <table className="w-full border-collapse text-left text-sm">
                  <tbody className="divide-y divide-slate-200">
                    {[...Array(6)].map((_, i) => (
                      <tr key={i} className="animate-pulse bg-white">
                        <td className="py-3.5 pl-4 pr-2 w-10">
                          <div className="h-4 w-4 rounded bg-slate-200" />
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-lg bg-slate-200" />
                            <div className="h-4 w-48 rounded bg-slate-200" />
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="h-4 w-28 rounded bg-slate-200" />
                        </td>
                        {[...Array(4)].map((__, j) => (
                          <td key={j} className="py-3.5 px-3">
                            <div className="ml-auto h-4 w-10 rounded bg-slate-200" />
                          </td>
                        ))}
                        <td className="py-3.5 pl-3 pr-6">
                          <div className="ml-auto h-4 w-8 rounded bg-slate-200" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : pageItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-16 text-center text-sm text-slate-600">
                <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-charcoal-navy">
                  <PageIcon name="inventory" />
                </span>
                <p className="font-semibold text-base text-charcoal-navy">
                  {searchQuery ? "No matching products found" : "No inventory items yet"}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {searchQuery
                    ? `No products match "${searchQuery}".`
                    : "Click Import to upload your product inventory file (CSV or Excel)."}
                </p>
                {!searchQuery && (
                  <button
                    type="button"
                    onClick={() => setIsImportModalOpen(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600/90 transition shadow-xs cursor-pointer"
                  >
                    Import products
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto min-h-75 pb-16">
                <table className="w-full border-collapse text-left text-sm text-charcoal-navy">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-xs font-medium text-ink whitespace-nowrap select-none">
                      <th className="py-3 pl-4 pr-2 w-10">
                        <input
                          type="checkbox"
                          checked={allOnPageSelected}
                          onChange={toggleSelectAll}
                          aria-label="Select all products on page"
                          className="h-4 w-4 rounded border-slate-300 accent-orange-600 cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-3 min-w-70">Product</th>
                      {visibleOrderedColumns.map((col, idx) => {
                        const isLast = idx === visibleOrderedColumns.length - 1;
                        return (
                          <th
                            key={col.key}
                            className={`py-3 ${isLast ? "pl-3 pr-6" : "px-3"} ${
                              col.align === "right" ? "text-right" : ""
                            } ${col.minWidth}`}
                          >
                            {col.tooltip ? (
                              <span
                                className="border-b border-dotted border-slate-400 cursor-help"
                                title={col.tooltip}
                              >
                                {col.label}
                              </span>
                            ) : (
                              col.label
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200">
                    {pageItems.map((item) => {
                      const onHand =
                        (item.available || 0) + (item.committed || 0) + (item.unavailable || 0);
                      const isSelected = selectedIds.has(item.id);
                      const open = popover?.id === item.id ? popover.kind : null;
                      const isEditingThisOnHand = open !== null;

                      const renderColumnCell = (col, isLast) => {
                        const padClass = isLast ? "pl-3 pr-6" : "px-3";

                        if (col.key === "sku") {
                          return (
                            <td key={col.key} className={`py-2.5 ${padClass}`}>
                              <span className="text-sm text-ink select-all">{item.sku || "—"}</span>
                            </td>
                          );
                        }

                        if (col.key === "bin_name") {
                          return (
                            <td key={col.key} className={`py-2.5 ${padClass}`}>
                              <span className="text-sm text-slate-600">
                                {item.binName || item.bin_name || "—"}
                              </span>
                            </td>
                          );
                        }

                        if (col.key === "unavailable") {
                          return (
                            <td key={col.key} className={`py-2.5 ${padClass} text-right relative`}>
                              <button
                                type="button"
                                disabled={!item.itemId}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPopover(
                                    open === "unavailable"
                                      ? null
                                      : { id: item.id, kind: "unavailable" }
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-medium text-charcoal-navy transition hover:bg-slate-200 disabled:hover:bg-transparent cursor-pointer"
                                title="See why stock is unavailable"
                              >
                                {item.unavailable ?? 0}
                                <Icon name="chevron-down" className="h-3 w-3 text-slate-500" />
                              </button>
                              {open === "unavailable" && (
                                <BreakdownPopover
                                  item={item}
                                  kind="unavailable"
                                  canManage={canManage}
                                  onChange={(change) => saveUnavailable(item, change)}
                                  onHistory={() => {
                                    setPopover(null);
                                    setHistoryItem(item);
                                  }}
                                  onClose={() => setPopover(null)}
                                />
                              )}
                            </td>
                          );
                        }

                        if (col.key === "committed") {
                          return (
                            <td key={col.key} className={`py-2.5 ${padClass} text-right relative`}>
                              <button
                                type="button"
                                disabled={!item.itemId}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPopover(
                                    open === "committed" ? null : { id: item.id, kind: "committed" }
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-medium text-charcoal-navy transition hover:bg-slate-200 disabled:hover:bg-transparent cursor-pointer"
                                title="See which orders hold this stock"
                              >
                                {item.committed ?? 0}
                                <Icon name="chevron-down" className="h-3 w-3 text-slate-500" />
                              </button>
                              {open === "committed" && (
                                <BreakdownPopover
                                  item={item}
                                  kind="committed"
                                  canManage={canManage}
                                  onChange={() => Promise.resolve("")}
                                  onHistory={() => {
                                    setPopover(null);
                                    setHistoryItem(item);
                                  }}
                                  onClose={() => setPopover(null)}
                                />
                              )}
                            </td>
                          );
                        }

                        if (col.key === "available") {
                          return (
                            <td key={col.key} className={`py-2.5 ${padClass} text-right relative`}>
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPopover(
                                    open === "available" ? null : { id: item.id, kind: "available" }
                                  );
                                }}
                                className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-sm font-medium text-charcoal-navy transition cursor-pointer select-none hover:bg-slate-200"
                                title="Click to adjust quantity"
                              >
                                <span>{item.available ?? 0}</span>
                                <Icon name="pencil" className="h-3 w-3 text-slate-500" />
                              </button>
                              {open === "available" && (
                                <AdjustPopover
                                  item={item}
                                  target="available"
                                  currentValue={item.available ?? 0}
                                  onSave={(payload) => saveStock(item, payload, "available")}
                                  onHistory={() => {
                                    setPopover(null);
                                    setHistoryItem(item);
                                  }}
                                  onClose={() => setPopover(null)}
                                />
                              )}
                            </td>
                          );
                        }

                        if (col.key === "on_hand") {
                          return (
                            <td key={col.key} className={`py-2.5 ${padClass} text-right relative`}>
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPopover(
                                    open === "onhand" ? null : { id: item.id, kind: "onhand" }
                                  );
                                }}
                                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-sm font-medium transition cursor-pointer select-none ${
                                  open === "onhand"
                                    ? "bg-slate-200 text-charcoal-navy ring-1 ring-slate-400"
                                    : onHand < 0
                                      ? "text-orange-700 hover:bg-slate-200"
                                      : "text-charcoal-navy hover:bg-slate-200"
                                }`}
                                title="Click to edit on hand quantity"
                              >
                                <span>{onHand}</span>
                                <Icon name="pencil" className="h-3 w-3 text-slate-500" />
                              </button>

                              {open === "onhand" && (
                                <AdjustPopover
                                  item={item}
                                  target="onhand"
                                  currentValue={onHand}
                                  onSave={(payload) => saveStock(item, payload, "on hand")}
                                  onHistory={() => {
                                    setPopover(null);
                                    setHistoryItem(item);
                                  }}
                                  onClose={() => setPopover(null)}
                                />
                              )}
                            </td>
                          );
                        }

                        if (col.key === "incoming") {
                          return (
                            <td key={col.key} className={`py-2.5 ${padClass} text-right`}>
                              <span className="inline-flex items-center gap-1 px-2 py-1 text-sm font-medium text-charcoal-navy">
                                {item.incoming ?? 0}
                                <Icon name="chevron-down" className="h-3 w-3 text-slate-500" />
                              </span>
                            </td>
                          );
                        }

                        return null;
                      };

                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-slate-50 transition-colors ${
                            isSelected ? "bg-slate-100" : "bg-white"
                          } ${isEditingThisOnHand ? "bg-slate-50" : ""}`}
                        >
                          {/* Checkbox */}
                          <td className="py-2.5 pl-4 pr-2">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectOne(item.id)}
                              aria-label={`Select ${item.title}`}
                              className="h-4 w-4 rounded border-slate-300 accent-orange-600 cursor-pointer"
                            />
                          </td>

                          {/* Product Thumbnail + Title */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-3">
                              <ProductThumbnail item={item} />
                              <Link
                                to={`/admin/online-store/products/${item.product}`}
                                className="font-medium text-charcoal-navy hover:text-violet-600 hover:underline line-clamp-1 leading-snug"
                                title={item.title}
                              >
                                {item.title}
                              </Link>
                            </div>
                          </td>

                          {visibleOrderedColumns.map((col, idx) =>
                            renderColumnCell(col, idx === visibleOrderedColumns.length - 1)
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* PAGINATION BAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs sm:text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <label htmlFor="inventory-page-size" className="text-xs text-slate-600">
                  Rows per page:
                </label>
                <select
                  id="inventory-page-size"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-charcoal-navy outline-none hover:bg-slate-100 cursor-pointer"
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-medium text-charcoal-navy">
                  {totalItems > 0
                    ? `${startIndex + 1}–${Math.min(startIndex + pageSize, totalItems)} of ${totalItems}`
                    : "0 of 0"}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <Icon name="chevron-left" className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <Icon name="chevron-right" className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* FOOTER LINK */}
          <div className="mt-8 mb-6 text-center">
            <a
              href="https://help.shopify.com/en/manual/products/inventory"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-slate-600 hover:text-orange-600 hover:underline"
            >
              Learn more about managing inventory
            </a>
          </div>
        </main>
      </div>

      {/* STOCK HISTORY */}
      {historyItem && <HistoryModal item={historyItem} onClose={() => setHistoryItem(null)} />}

      {/* STOCK COUNTS MODAL */}
      {isStockCountsOpen && (
        <StockCountsModal
          items={items}
          locations={locationsList}
          onClose={() => setIsStockCountsOpen(false)}
          onStartCount={() =>
            flash(
              "Stock count session initiated. Use the count sheet to record physical inventory."
            )
          }
        />
      )}

      {/* REUSABLE IMPORT MODAL */}
      {isImportModalOpen && (
        <ImportModal
          onClose={() => setIsImportModalOpen(false)}
          onImportSuccess={handleImportSuccess}
        />
      )}
    </div>
  );
}
