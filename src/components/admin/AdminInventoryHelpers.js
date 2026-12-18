import { useEffect } from "react";

// Reasons offered in the adjust popup, and the key the server stores for each
export const ADJUST_REASONS = {
  Correction: "correction",
  "Inventory count": "cycle_count",
  Received: "received",
  Damaged: "shrinkage",
  Returned: "return_restock",
  Promotion: "other",
};

// Why stock is set aside (Unavailable)
export const UNAVAILABLE_REASONS = {
  damaged: "Damaged",
  quality_control: "Quality control",
  safety_stock: "Safety stock",
  other: "Other",
};

export const listOf = (res) =>
  res?.ok ? (Array.isArray(res.data) ? res.data : res.data?.results || []) : [];

// Text of a failed request
export function errorText(res) {
  return (
    res?.formError ||
    Object.values(res?.fieldErrors || {})[0] ||
    res?.error ||
    "Something went wrong. Please try again."
  );
}

// One row per stock record (product variant at a location). A variant with no stock record yet
// is listed too, with 0, at the store's first location: adjusting it creates the record.
export function buildRows(stock, products, locations) {
  const image = {};
  products.forEach((p) => {
    image[p.id] = p.images?.[0]?.url || null;
  });

  const rows = stock.map((s) => ({
    id: s.id,
    itemId: s.id,
    product: s.product,
    variant: s.variant,
    location: s.location,
    locationName: s.location_name,
    title: s.product_title,
    sku: s.sku,
    image_url: image[s.product] || null,
    available: s.available,
    committed: s.committed,
    unavailable: s.unavailable,
    incoming: s.incoming,
  }));

  const tracked = new Set(stock.map((s) => s.variant));
  const first = locations[0];
  products.forEach((p) => {
    (p.variants || []).forEach((v) => {
      if (tracked.has(v.id)) return;
      rows.push({
        id: `variant-${v.id}`,
        itemId: null,
        product: p.id,
        variant: v.id,
        location: first?.id || null,
        locationName: first?.name || "",
        title: p.title,
        sku: v.sku,
        image_url: image[p.id] || null,
        available: 0,
        committed: 0,
        unavailable: 0,
        incoming: 0,
      });
    });
  });

  return rows.sort(
    (a, b) =>
      (a.title || "").localeCompare(b.title || "") || (a.sku || "").localeCompare(b.sku || "")
  );
}

export const INVENTORY_COLUMNS = [
  { key: "sku", label: "SKU", align: "left", minWidth: "min-w-50" },
  {
    key: "unavailable",
    label: "Unavailable",
    align: "right",
    minWidth: "min-w-25",
    tooltip: "Unavailable inventory",
  },
  {
    key: "committed",
    label: "Committed",
    align: "right",
    minWidth: "min-w-25",
    tooltip: "Committed to open orders",
  },
  {
    key: "available",
    label: "Available",
    align: "right",
    minWidth: "min-w-25",
    tooltip: "Available to sell",
  },
  {
    key: "on_hand",
    label: "On hand",
    align: "right",
    minWidth: "min-w-27.5",
    tooltip: "Total on hand: Available + Committed + Unavailable",
  },
  {
    key: "incoming",
    label: "Incoming",
    align: "right",
    minWidth: "min-w-22.5",
    tooltip: "Inventory on the way to your location",
  },
  {
    key: "bin_name",
    label: "Bin name",
    align: "left",
    minWidth: "min-w-32",
    tooltip: "Storage bin name",
  },
];

export const DEFAULT_COLUMN_ORDER = INVENTORY_COLUMNS.map((c) => c.key);

export const DEFAULT_VISIBLE_COLUMNS = [
  "sku",
  "unavailable",
  "committed",
  "available",
  "on_hand",
  "incoming",
];

export const INVENTORY_SORT_OPTIONS = [
  { key: "product", label: "Product", type: "text" },
  { key: "sku", label: "SKU", type: "text" },
  { key: "on_hand", label: "On hand", type: "number" },
  { key: "available", label: "Available", type: "number" },
  { key: "committed", label: "Committed", type: "number" },
  { key: "incoming", label: "Incoming", type: "number" },
  { key: "unavailable", label: "Unavailable", type: "number" },
  { key: "bin_name", label: "Bin name", type: "text" },
];

export function sortInventoryRows(rows, sortField, sortDirection) {
  const dir = sortDirection === "desc" ? -1 : 1;
  const option =
    INVENTORY_SORT_OPTIONS.find((o) => o.key === sortField) || INVENTORY_SORT_OPTIONS[0];

  const getValue = (item) => {
    if (option.key === "product") return item.title || "";
    if (option.key === "sku") return item.sku || "";
    if (option.key === "bin_name") return item.binName || item.bin_name || "";
    if (option.key === "on_hand") {
      return (
        Number(item.available || 0) + Number(item.committed || 0) + Number(item.unavailable || 0)
      );
    }
    const n = Number(item[option.key] ?? 0);
    return Number.isNaN(n) ? 0 : n;
  };

  return [...rows].sort((a, b) => {
    const av = getValue(a);
    const bv = getValue(b);
    let cmp;

    if (option.type === "number") {
      cmp = av - bv;
    } else {
      const as = String(av).trim();
      const bs = String(bv).trim();
      if (!as && bs) return 1;
      if (as && !bs) return -1;
      cmp = as.localeCompare(bs, undefined, { numeric: true, sensitivity: "base" });
    }

    if (cmp !== 0) return cmp * dir;
    return (
      (a.title || "").localeCompare(b.title || "", undefined, { sensitivity: "base" }) ||
      (a.sku || "").localeCompare(b.sku || "", undefined, { sensitivity: "base" })
    );
  });
}

export function loadInventoryPrefs(storeId) {
  const defaults = {
    columnOrder: DEFAULT_COLUMN_ORDER,
    visibleColumns: DEFAULT_VISIBLE_COLUMNS,
    sortField: "product",
    sortDirection: "asc",
  };
  try {
    const raw = window.localStorage.getItem(`tss_inventory_table_prefs_${storeId || "default"}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const validKeys = new Set(DEFAULT_COLUMN_ORDER);
    const validSortKeys = new Set(INVENTORY_SORT_OPTIONS.map((o) => o.key));

    const savedOrder = Array.isArray(parsed.columnOrder)
      ? parsed.columnOrder.filter((k) => validKeys.has(k))
      : [];
    const missingOrder = DEFAULT_COLUMN_ORDER.filter((k) => !savedOrder.includes(k));
    const columnOrder = [...savedOrder, ...missingOrder];

    const visibleColumns = Array.isArray(parsed.visibleColumns)
      ? parsed.visibleColumns.filter((k) => validKeys.has(k))
      : DEFAULT_VISIBLE_COLUMNS;

    const sortField = validSortKeys.has(parsed.sortField) ? parsed.sortField : "product";
    const sortDirection = parsed.sortDirection === "desc" ? "desc" : "asc";

    return { columnOrder, visibleColumns, sortField, sortDirection };
  } catch {
    return defaults;
  }
}

export function saveInventoryPrefs(storeId, prefs) {
  try {
    window.localStorage.setItem(
      `tss_inventory_table_prefs_${storeId || "default"}`,
      JSON.stringify(prefs)
    );
  } catch {
    // Ignore storage quota / private mode errors
  }
}

// Closes a popover when you click outside it
export function useClickOutside(ref, onClose) {
  useEffect(() => {
    function handleClickOutside(event) {
      if (ref.current && !ref.current.contains(event.target)) onClose();
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [ref, onClose]);
}
