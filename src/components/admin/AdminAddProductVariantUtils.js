import { formatAmount } from "@/lib/formatPrice";

/* ---------- variants ---------- */

// Product.options: [{ name, values }] in display order; each variant's values: variant.options = { [name]: value }
export const MAX_PRODUCT_OPTIONS = 3;
export const MAX_VARIANTS = 100;

export const firstFields = (v) => ({
  price: v?.price ?? "",
  compareAt: v?.compare_at_price ?? "",
  costPerItem: v?.cost_per_item ?? "",
  sku: v?.sku || "",
  weight: v?.weight && Number(v.weight) > 0 ? v.weight : "",
});

export const isMoney = (s) => /^\d+(\.\d{1,2})?$/.test(String(s).trim());
export const isWhole = (s) => /^\d+$/.test(String(s).trim());
export const isWeight = (s) => /^\d+(\.\d{1,3})?$/.test(String(s).trim());
export const formatStorePrice = (value, currency) =>
  value === "" || value == null || Number.isNaN(Number(value))
    ? ""
    : formatAmount(String(value), currency);

// "Single / 375ML", else the SKU, else "Default variant"
export const variantName = (v, options) => {
  const values = options.map((o) => v.options?.[o.name]).filter(Boolean);
  return values.length ? values.join(" / ") : v.sku || "Default variant";
};
export const comboKey = (values, options) =>
  options.map((o) => (values?.[o.name] || "").toLowerCase()).join("\u0000");

// Every combination of the options' values, in option order
export const combinations = (options) =>
  options.reduce(
    (acc, o) => acc.flatMap((combo) => o.values.map((value) => ({ ...combo, [o.name]: value }))),
    [{}]
  );

let draftSeq = 0;
export const draftId = () => `draft-${(draftSeq += 1)}`;

// Stock of a variant from the inventory rows: not tracked when it has no row anywhere
export function stockOf(variant, items, location) {
  const rows = items.filter((i) => i.variant === variant.id);
  if (!rows.length) return { tracked: false, available: null };
  if (location === "all")
    return { tracked: true, available: rows.reduce((n, i) => n + i.available, 0) };
  const row = rows.find((i) => i.location === location);
  return { tracked: true, available: row ? row.available : null };
}

export function stockStatus(stock) {
  if (!stock.tracked) return "untracked";
  if (stock.available == null || stock.available === 0) return "out";
  return stock.available < 0 ? "oversold" : "in";
}

export const STOCK_FILTERS = [
  { value: "in", label: "In stock" },
  { value: "out", label: "Out of stock" },
  { value: "oversold", label: "Oversold" },
  { value: "untracked", label: "Not tracked" },
];
