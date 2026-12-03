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
