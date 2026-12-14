import { useState, useEffect } from "react";
import { Search, ImageIcon, Circle } from "lucide-react";
import Icon from "@/components/Icons";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { useStoreCurrency } from "@/lib/formatPrice";
import { Card, OptionPicker, currencyGlyph } from "./AdminAddProductFormFields";
import {
  Modal,
  TriCheckbox,
  ghostButton,
  outlineButton,
  primaryButton,
  cellInput,
  notYet,
} from "./AdminAddProductModalParts";
import { listOf } from "./AdminAddProductUtils";
import {
  MAX_PRODUCT_OPTIONS,
  stockOf,
  stockStatus,
  STOCK_FILTERS,
  variantName,
  isMoney,
  isWhole,
} from "./AdminAddProductVariantUtils";
import OptionsEditor from "./AdminAddProductOptionsEditor";
import VariantEditor from "./AdminAddProductVariantEditor";
import BulkEditor from "./AdminAddProductBulkEditor";

function VariantsSection({
  productId,
  productTitle,
  productImage,
  options,
  variants,
  locations,
  canEdit,
  canSeeStock,
  canSetStock,
  stockVersion,
  channelCount,
  onSaved,
  onDirtyChange,
}) {
  const storeCurrency = useStoreCurrency();
  const [items, setItems] = useState([]);
  const [stockState, setStockState] = useState(canSeeStock ? "loading" : "hidden");
  const [stockError, setStockError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [location, setLocation] = useState("all");
  const [search, setSearch] = useState("");
  const [optionFilters, setOptionFilters] = useState({});
  const [stockFilter, setStockFilter] = useState("");
  const [groupBy, setGroupBy] = useState("");
  const [toolbarOpen, setToolbarOpen] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [selected, setSelected] = useState([]);
  const [priceDrafts, setPriceDrafts] = useState({}); // { [variantId]: "12.50" }
  const [stockDrafts, setStockDrafts] = useState({}); // { "variantId|locationId": "5" }
  const [groupPrices, setGroupPrices] = useState({}); // what was typed in each group's price box
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null); // { kind: "success" | "error", text, failed? }
  const [modal, setModal] = useState(null); // { type: "options" | "variant" | "bulk" | "delete" | "image", ... }

  useEffect(() => {
    if (!canSeeStock || !productId) return undefined;
    let cancelled = false;
    apiGet(`/api/v1/inventory/items/?product=${productId}`).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setItems(listOf(res));
        setStockState("ready");
      } else {
        setStockError(res.error || "Stock couldn't be loaded.");
        setStockState("error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [productId, canSeeStock, stockVersion, reloadKey]);

  const draftCount = Object.keys(priceDrafts).length + Object.keys(stockDrafts).length;
  useEffect(() => {
    onDirtyChange(draftCount > 0);
  }, [draftCount]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fresh variants and options from the server after any save
  const refresh = async ({ stock } = {}) => {
    if (stock) setReloadKey((n) => n + 1);
    const res = await apiGet(`/api/v1/catalog/products/${productId}/`);
    if (!res.ok) {
      setNotice({
        kind: "error",
        text: "Saved, but the list couldn't be refreshed. Reload the page to see it.",
      });
      return false;
    }
    const fresh = res.data.variants || [];
    onSaved(fresh, res.data.options || []);
    const ids = new Set(fresh.map((v) => v.id));
    setSelected((prev) => prev.filter((id) => ids.has(id)));
    return true;
  };

  if (!productId) {
    return (
      <Card
        title="Variants"
        hint="Options such as pack size or volume, each with its own price, SKU and stock."
      >
        <p className="text-[14px] leading-5 text-slate-500">
          Save the product first, then add options and variants here.
        </p>
      </Card>
    );
  }

  const locationName =
    location === "all" ? "all locations" : locations.find((l) => l.id === location)?.name || "";
  const stockFor = (v) => stockOf(v, items, location);
  const q = search.trim().toLowerCase();
  const shown = variants.filter((v) => {
    if (
      q &&
      ![productTitle, variantName(v, options), v.sku, ...Object.values(v.options || {})].some(
        (text) => (text || "").toLowerCase().includes(q)
      )
    )
      return false;
    for (const [name, value] of Object.entries(optionFilters))
      if (value && v.options?.[name] !== value) return false;
    if (stockFilter && stockState === "ready" && stockStatus(stockFor(v)) !== stockFilter)
      return false;
    return true;
  });
  const shownIds = shown.map((v) => v.id);
  const allShownSelected = shown.length > 0 && shownIds.every((id) => selected.includes(id));
  const someShownSelected = shownIds.some((id) => selected.includes(id));
  const toggleIds = (ids, on) =>
    setSelected((prev) =>
      on ? [...new Set([...prev, ...ids])] : prev.filter((id) => !ids.includes(id))
    );
  const selectedVariants = variants.filter((v) => selected.includes(v.id));

  const activeFilters = [
    q && { key: "search", label: `Search: "${search.trim()}"`, clear: () => setSearch("") },
    ...Object.entries(optionFilters)
      .filter(([, value]) => value)
      .map(([name, value]) => ({
        key: `opt-${name}`,
        label: `${name}: ${value}`,
        clear: () => setOptionFilters((prev) => ({ ...prev, [name]: "" })),
      })),
    location !== "all" && {
      key: "location",
      label: `Location: ${locationName}`,
      clear: () => setLocation("all"),
    },
    stockFilter && {
      key: "stock",
      label: STOCK_FILTERS.find((f) => f.value === stockFilter)?.label,
      clear: () => setStockFilter(""),
    },
  ].filter(Boolean);
  const clearFilters = () => {
    setSearch("");
    setOptionFilters({});
    setLocation("all");
    setStockFilter("");
  };

  const setPriceDraft = (v, value) =>
    setPriceDrafts((prev) => {
      const next = { ...prev };
      if (value === v.price) delete next[v.id];
      else next[v.id] = value;
      return next;
    });
  const setStockDraft = (v, value) =>
    setStockDrafts((prev) => {
      const key = `${v.id}|${location}`;
      const saved = items.find((i) => i.variant === v.id && i.location === location);
      const next = { ...prev };
      if (value === (saved ? String(saved.available) : "")) delete next[key];
      else next[key] = value;
      return next;
    });
  const draftProblems = [
    ...Object.entries(priceDrafts)
      .filter(([, value]) => !isMoney(value))
      .map(
        ([id]) =>
          `${variantName(variants.find((v) => v.id === id) || {}, options)}: enter a price, like 12.50.`
      ),
    ...Object.entries(stockDrafts)
      .filter(([, value]) => !isWhole(value))
      .map(
        ([key]) =>
          `${variantName(variants.find((v) => v.id === key.split("|")[0]) || {}, options)}: stock must be a whole number.`
      ),
  ];

  const discardDrafts = () => {
    if (window.confirm(`Discard ${draftCount} unsaved change${draftCount === 1 ? "" : "s"}?`)) {
      setPriceDrafts({});
      setStockDrafts({});
      setGroupPrices({});
      setNotice(null);
    }
  };

  // Inline edits: each price on its own variant, each stock count through the inventory API
  const saveDrafts = async () => {
    if (saving || !draftCount || draftProblems.length) return;
    setSaving(true);
    setNotice(null);
    const failed = [];
    let savedCount = 0;
    let stockSaved = false;
    const keptPrices = {};
    const keptStock = {};
    for (const [id, value] of Object.entries(priceDrafts)) {
      const res = await apiPatch(`/api/v1/catalog/variants/${id}/`, { price: value });
      if (res.ok) savedCount += 1;
      else {
        keptPrices[id] = value;
        failed.push(
          `${variantName(variants.find((v) => v.id === id) || {}, options)} price: ${res.formError || Object.values(res.fieldErrors || {})[0] || res.error}`
        );
      }
    }
    for (const [key, value] of Object.entries(stockDrafts)) {
      const [variant, loc] = key.split("|");
      const res = await apiPost("/api/v1/inventory/items/set/", {
        variant,
        location: loc,
        available: Number(value),
        reason: "correction",
      });
      if (res.ok) {
        savedCount += 1;
        stockSaved = true;
      } else {
        keptStock[key] = value;
        failed.push(
          `${variantName(variants.find((v) => v.id === variant) || {}, options)} stock: ${res.error}`
        );
      }
    }
    setPriceDrafts(keptPrices);
    setStockDrafts(keptStock);
    setGroupPrices({});
    await refresh({ stock: stockSaved });
    setSaving(false);
    setNotice(
      failed.length
        ? {
            kind: "error",
            text: `${savedCount} saved, ${failed.length} failed. The failed edits are kept.`,
            failed,
          }
        : { kind: "success", text: `Saved ${savedCount} change${savedCount === 1 ? "" : "s"}.` }
    );
  };

  const deleteSelected = async () => {
    const targets = selectedVariants;
    setModal({ type: "delete", busy: true });
    const failed = [];
    for (const v of targets) {
      const res = await apiDelete(`/api/v1/catalog/variants/${v.id}/`);
      if (!res.ok) failed.push(`${variantName(v, options)}: ${res.error}`);
    }
    setModal(null);
    await refresh({ stock: true });
    setNotice(
      failed.length
        ? {
            kind: "error",
            text: `${targets.length - failed.length} deleted, ${failed.length} not deleted.`,
            failed,
          }
        : {
            kind: "success",
            text: `Deleted ${targets.length} variant${targets.length === 1 ? "" : "s"}.`,
          }
    );
  };

  const stop = (e) => e.stopPropagation();
  const openEditor = (v) => canEdit && setModal({ type: "variant", id: v.id });

  const priceCell = (v) => {
    const value = priceDrafts[v.id] ?? v.price;
    const edited = v.id in priceDrafts;
    const bad = edited && !isMoney(value);
    return (
      <div className="relative w-[130px]" onClick={stop}>
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[14px] leading-5 text-slate-400">
          {currencyGlyph(storeCurrency)}
        </span>
        <input
          value={value}
          onChange={(e) => setPriceDraft(v, e.target.value)}
          onBlur={() => edited && isMoney(value) && setPriceDraft(v, Number(value).toFixed(2))}
          inputMode="decimal"
          aria-label={`Price for ${variantName(v, options)} in ${storeCurrency || "—"}`}
          aria-invalid={bad}
          title={bad ? "Enter a price, like 12.50." : undefined}
          className={`${cellInput} pl-6 ${edited ? "border-amber-400 bg-amber-50" : ""} ${bad ? "border-red-500" : ""}`}
        />
      </div>
    );
  };

  const stockCell = (v) => {
    if (!canSeeStock) return <span className="text-slate-400">—</span>;
    if (stockState === "loading")
      return <span className="text-[12.5px] text-slate-400">Loading...</span>;
    if (stockState === "error")
      return <span className="text-[12.5px] text-red-600">Unavailable</span>;
    const stock = stockFor(v);
    const key = `${v.id}|${location}`;
    const label = !stock.tracked
      ? "Not tracked"
      : stock.available == null
        ? "Not stocked"
        : String(stock.available);
    if (location === "all" || !canSetStock || !canEdit) {
      return (
        <span
          className={stock.tracked && stock.available != null ? "text-slate-900" : "text-slate-500"}
        >
          {label}
          {stock.tracked && stock.available < 0 && (
            <span className="ml-1 text-[12.5px] text-red-700">(oversold)</span>
          )}
        </span>
      );
    }
    const edited = key in stockDrafts;
    const value = stockDrafts[key] ?? (stock.available == null ? "" : String(stock.available));
    return (
      <div onClick={stop} className="w-24">
        <input
          value={value}
          onChange={(e) => setStockDraft(v, e.target.value)}
          placeholder={stock.tracked ? "Not stocked" : "Not tracked"}
          inputMode="numeric"
          aria-label={`Available at ${locationName} for ${variantName(v, options)}`}
          className={`${cellInput} ${edited ? "border-amber-400 bg-amber-50" : ""} ${edited && !isWhole(value) ? "border-red-500" : ""}`}
        />
      </div>
    );
  };

  const imageButton = (count, label) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (canEdit) setModal({ type: "image", count });
      }}
      aria-label={label}
      className="flex h-[56px] w-[72px] items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-blue-500 hover:border-blue-400"
    >
      <ImageIcon className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
    </button>
  );

  const publishingCell = () => (
    <span
      className="inline-flex items-center gap-1 text-[12.5px] text-slate-600"
      title="Set on the product"
    >
      <Circle className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
      {channelCount ?? 0}
    </span>
  );

  const row = (v, indent) => (
    <tr
      key={v.id}
      onClick={() => openEditor(v)}
      className={`border-t border-slate-100 ${canEdit ? "cursor-pointer hover:bg-slate-50" : ""}`}
    >
      <td className={`py-2 pr-2 ${indent ? "pl-10" : "pl-4"}`} onClick={stop}>
        <TriCheckbox
          checked={selected.includes(v.id)}
          onChange={(e) => toggleIds([v.id], e.target.checked)}
          label={`Select ${variantName(v, options)}`}
        />
      </td>
      <td className="px-2 py-2">{imageButton(1, `Image for ${variantName(v, options)}`)}</td>
      <td className="px-2 py-2">
        {canEdit ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openEditor(v);
            }}
            className="text-left text-[14px] leading-5 font-medium text-slate-900 hover:underline"
          >
            {variantName(v, options)}
          </button>
        ) : (
          <span className="text-[14px] leading-5 font-medium text-slate-900">
            {variantName(v, options)}
          </span>
        )}
        <span className="block text-[12.5px] text-slate-500">
          {v.sku ? `SKU ${v.sku}` : "No SKU"}
        </span>
      </td>
      <td className="px-2 py-2">{priceCell(v)}</td>
      <td className="px-2 py-2">{stockCell(v)}</td>
      <td className="px-2 py-2" onClick={stop}>
        {publishingCell()}
      </td>
    </tr>
  );

  const groups =
    groupBy && options.length > 1
      ? (options.find((o) => o.name === groupBy)?.values || [])
          .map((value) => ({ value, rows: shown.filter((v) => v.options?.[groupBy] === value) }))
          .filter((g) => g.rows.length)
      : null;

  const groupRow = (g) => {
    const ids = g.rows.map((v) => v.id);
    const open = expanded[g.value];
    const prices = g.rows.map((v) => Number(priceDrafts[v.id] ?? v.price));
    const low = Math.min(...prices);
    const high = Math.max(...prices);
    const tracked = g.rows.filter((v) => stockFor(v).tracked);
    const total = tracked.reduce((n, v) => n + (stockFor(v).available || 0), 0);
    return (
      <tr key={`group-${g.value}`} className="border-t border-slate-200 bg-slate-50/60">
        <td className="py-2 pl-4 pr-2">
          <TriCheckbox
            checked={ids.every((id) => selected.includes(id))}
            indeterminate={ids.some((id) => selected.includes(id))}
            onChange={(e) => toggleIds(ids, e.target.checked)}
            label={`Select all ${g.rows.length} ${g.value} variants`}
          />
        </td>
        <td className="px-2 py-2">
          {imageButton(g.rows.length, `Image for the ${g.rows.length} ${g.value} variants`)}
        </td>
        <td className="px-2 py-2">
          <button
            type="button"
            onClick={() => setExpanded((prev) => ({ ...prev, [g.value]: !open }))}
            aria-expanded={Boolean(open)}
            className="flex items-center gap-1.5 text-left text-[14px] leading-5 font-semibold text-slate-900"
          >
            <Icon name={open ? "chevron-down" : "chevron-right"} className="h-3.5 w-3.5 shrink-0" />
            {g.value}
          </button>
          <span className="block pl-4 text-[12.5px] text-slate-500">
            {g.rows.length} variant{g.rows.length === 1 ? "" : "s"}
          </span>
        </td>
        <td className="px-2 py-2">
          <div className="relative w-[130px]">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[14px] leading-5 text-slate-400">
              $
            </span>
            <input
              value={groupPrices[g.value] ?? ""}
              placeholder={low === high ? low.toFixed(2) : `${low.toFixed(2)}–${high.toFixed(2)}`}
              onChange={(e) => {
                const value = e.target.value;
                setGroupPrices((prev) => ({ ...prev, [g.value]: value }));
                g.rows.forEach((v) => setPriceDraft(v, value));
              }}
              inputMode="decimal"
              aria-label={`Price for all ${g.rows.length} ${g.value} variants`}
              aria-describedby={`group-help-${g.value}`}
              className={`${cellInput} pl-6`}
            />
          </div>
          <span id={`group-help-${g.value}`} className="mt-0.5 block text-[12px] text-slate-500">
            Applies to {g.rows.length} variant{g.rows.length === 1 ? "" : "s"}
          </span>
        </td>
        <td className="px-2 py-2 text-[14px] leading-5 text-slate-700">
          {!canSeeStock || stockState !== "ready" ? "—" : tracked.length ? total : "Not tracked"}
          <span className="block text-[12px] text-slate-500">Total, read-only</span>
        </td>
        <td className="px-2 py-2">{publishingCell()}</td>
      </tr>
    );
  };

  const totals = shown.filter((v) => stockFor(v).tracked);
  const totalAvailable = totals.reduce((n, v) => n + (stockFor(v).available || 0), 0);
  const untrackedCount = shown.length - totals.length;
  const selectClass =
    "h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-[14px] leading-5 text-slate-800 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10";

  return (
    <Card
      title="Variants"
      hint="Options such as pack size or volume, each with its own price, SKU and stock. Each variant keeps its own stock."
      action={
        canEdit && (
          <button
            type="button"
            onClick={() => setModal({ type: "variant", id: null })}
            className={outlineButton}
          >
            + Add variant
          </button>
        )
      }
    >
      {/* Options */}
      <div className="rounded-xl border border-slate-200">
        {options.length ? (
          options.map((o) => (
            <div
              key={o.name}
              className="flex items-start gap-3 border-b border-slate-200 px-4 py-3 last:border-b-0"
            >
              <span
                aria-hidden="true"
                className="mt-1 flex h-5 w-4 shrink-0 cursor-grab flex-col flex-wrap items-center justify-center gap-[3px] text-slate-400"
              >
                {Array.from({ length: 6 }).map((_, i) => (
                  <span key={i} className="h-[3px] w-[3px] rounded-full bg-slate-400" />
                ))}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] leading-5 font-semibold text-slate-900">{o.name}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {o.values.map((value) => (
                    <span
                      key={value}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-[14px] leading-5 text-slate-800"
                    >
                      {value}
                    </span>
                  ))}
                </div>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setModal({ type: "options", only: o.name })}
                  className="shrink-0 text-[14px] leading-5 font-semibold text-charcoal-navy hover:underline"
                >
                  Edit
                </button>
              )}
            </div>
          ))
        ) : (
          <p className="px-4 py-3 text-[14px] leading-5 text-slate-500">
            No options yet. Add one, such as Pack size (Single, 4-pack, Case) or Volume (375ML,
            700ML).
          </p>
        )}
        {canEdit && (
          <div className="flex flex-wrap gap-3 border-t border-slate-200 px-4 py-2.5">
            {options.length < MAX_PRODUCT_OPTIONS ? (
              <OptionPicker
                label={options.length ? "Add another option" : "Add options like size or colour"}
                usedNames={options.map((o) => o.name)}
                onPick={(name) => setModal({ type: "options", add: name })}
              />
            ) : (
              <p className="text-[14px] leading-5 text-slate-500">
                A product can have up to {MAX_PRODUCT_OPTIONS} options. Edit or remove one to add
                another.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Toolbar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        {options.length > 1 ? (
          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value)}
            aria-label="Group variants by"
            className={selectClass}
          >
            <option value="">No grouping</option>
            {options.map((o) => (
              <option key={o.name} value={o.name}>
                Group by {o.name}
              </option>
            ))}
          </select>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => setToolbarOpen((v) => !v)}
          aria-expanded={toolbarOpen}
          aria-label="Search and filter variants"
          title="Search and filter"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
        >
          <Search className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>
      {toolbarOpen && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, option value or SKU"
            aria-label="Search variants"
            className={`${selectClass} min-w-48 flex-1`}
          />
          {options.map((o) => (
            <select
              key={o.name}
              value={optionFilters[o.name] || ""}
              onChange={(e) => setOptionFilters((prev) => ({ ...prev, [o.name]: e.target.value }))}
              aria-label={`Filter by ${o.name}`}
              className={selectClass}
            >
              <option value="">Any {o.name}</option>
              {o.values.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          ))}
          {canSeeStock && (
            <>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                aria-label="Location for stock"
                className={selectClass}
              >
                <option value="all">All locations</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
                aria-label="Filter by stock status"
                className={selectClass}
              >
                <option value="">Any stock status</option>
                {STOCK_FILTERS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      )}
      {activeFilters.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {activeFilters.map((f) => (
            <span
              key={f.key}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[12.5px] text-slate-700"
            >
              {f.label}
              <button
                type="button"
                onClick={f.clear}
                aria-label={`Remove filter ${f.label}`}
                className="text-slate-500 hover:text-orange-600"
              >
                ×
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={clearFilters}
            className="text-[12.5px] font-semibold text-charcoal-navy hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}
      {canSeeStock && location === "all" && canSetStock && canEdit && (
        <p className="mt-2 text-[12.5px] text-slate-500">
          Choose a location to edit stock in the table.
        </p>
      )}
      {stockState === "error" && <p className="mt-2 text-[12.5px] text-red-600">{stockError}</p>}

      {/* Selection bar */}
      {selected.length > 0 && canEdit && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-orange-600 px-3 py-2 text-[14px] leading-5 text-white">
          <span className="font-semibold">{selected.length} selected</span>
          <button
            type="button"
            onClick={() => setModal({ type: "bulk" })}
            className="rounded-full bg-white/10 px-3 py-1 text-[12.5px] font-semibold hover:bg-white/20"
          >
            Bulk edit
          </button>
          <button
            type="button"
            disabled
            title={`Per-variant publishing: ${notYet.toLowerCase()}`}
            className="rounded-full bg-white/10 px-3 py-1 text-[12.5px] font-semibold opacity-50"
          >
            Manage publishing ({notYet})
          </button>
          <button
            type="button"
            onClick={() => setModal({ type: "delete" })}
            className="rounded-full bg-red-500/80 px-3 py-1 text-[12.5px] font-semibold hover:bg-red-500"
          >
            Delete variants
          </button>
          <button
            type="button"
            onClick={() => setSelected([])}
            className="ml-auto text-[12.5px] font-semibold text-white/80 hover:text-white"
          >
            Clear selection
          </button>
        </div>
      )}

      {/* Table */}
      <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full text-[14px] leading-5">
          <thead className="bg-slate-50 text-left text-[12.5px] font-semibold text-slate-600">
            <tr>
              <th className="py-2 pl-4 pr-2">
                <TriCheckbox
                  checked={allShownSelected}
                  indeterminate={someShownSelected}
                  onChange={(e) => toggleIds(shownIds, e.target.checked)}
                  label={`Select all ${shown.length} shown variants`}
                />
              </th>
              <th className="px-2 py-2">Image</th>
              <th className="px-2 py-2">Variant</th>
              <th className="px-2 py-2">Price ({storeCurrency || "—"})</th>
              <th className="px-2 py-2">
                Available{location === "all" ? "" : ` at ${locationName}`}
              </th>
              <th className="px-2 py-2">Publishing</th>
            </tr>
          </thead>
          <tbody>
            {groups
              ? groups.flatMap((g) => [
                  groupRow(g),
                  ...(expanded[g.value] ? g.rows.map((v) => row(v, true)) : []),
                ])
              : shown.map((v) => row(v, false))}
          </tbody>
        </table>
        {!variants.length && (
          <p className="px-4 py-6 text-center text-[14px] leading-5 text-slate-500">
            This product has no variants.
          </p>
        )}
        {variants.length > 0 && !shown.length && (
          <div className="px-4 py-6 text-center text-[14px] leading-5 text-slate-500">
            No variants match these filters.{" "}
            <button
              type="button"
              onClick={clearFilters}
              className="font-semibold text-charcoal-navy hover:underline"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* Unsaved inline edits */}
      {draftCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[14px] leading-5">
          <span className="font-medium text-amber-900">
            ● {draftCount} unsaved change{draftCount === 1 ? "" : "s"} in the table
          </span>
          <button
            type="button"
            onClick={discardDrafts}
            disabled={saving}
            className={`${ghostButton} ml-auto h-8`}
          >
            Discard
          </button>
          <button
            type="button"
            onClick={saveDrafts}
            disabled={saving || draftProblems.length > 0}
            className={`${primaryButton} h-8`}
          >
            {saving ? "Saving..." : "Save table changes"}
          </button>
          {draftProblems.length > 0 && (
            <ul role="alert" className="w-full list-disc pl-5 text-[12.5px] text-red-600">
              {draftProblems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className={`mt-3 rounded-xl border px-3 py-2 text-[14px] leading-5 ${notice.kind === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}
        >
          {notice.text}
          {notice.failed && (
            <ul className="mt-1 list-disc pl-5 text-[12.5px]">
              {notice.failed.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Footer */}
      {canSeeStock && (
        <p className="mt-3 border-t border-slate-200 pt-3 text-[14px] leading-5 text-slate-700">
          {stockState === "ready" ? (
            <>
              Total inventory at {locationName}:{" "}
              <span className="font-semibold">{totalAvailable} available</span>{" "}
              <span className="text-[12.5px] text-slate-500">
                (
                {shown.length === variants.length
                  ? "all variants"
                  : `${shown.length} filtered variants`}
                {untrackedCount ? `; ${untrackedCount} not tracked` : ""}. Saved stock only.)
              </span>
            </>
          ) : stockState === "loading" ? (
            "Loading stock..."
          ) : (
            "Total inventory: Unavailable"
          )}
        </p>
      )}

      {modal?.type === "options" && (
        <OptionsEditor
          productId={productId}
          options={options}
          variants={variants}
          startWithNew={modal.add ?? null}
          onlyOption={modal.only ?? null}
          onClose={() => setModal(null)}
          onApplied={async () => {
            setModal(null);
            await refresh({ stock: true });
            setNotice({ kind: "success", text: "Options and variants saved." });
          }}
        />
      )}
      {modal?.type === "variant" && (
        <VariantEditor
          productId={productId}
          variant={variants.find((v) => v.id === modal.id) || null}
          options={options}
          variants={variants}
          locations={locations}
          items={items}
          canSeeStock={canSeeStock}
          canSetStock={canSetStock}
          onClose={() => setModal(null)}
          onSaved={async ({ keepOpen }) => {
            if (!keepOpen) setModal(null);
            await refresh({ stock: true });
            if (!keepOpen)
              setNotice({ kind: "success", text: modal.id ? "Variant saved." : "Variant added." });
          }}
        />
      )}
      {modal?.type === "bulk" && (
        <BulkEditor
          rows={selectedVariants}
          options={options}
          locations={locations}
          location={location}
          items={items}
          canSetStock={canSetStock && canSeeStock}
          productTitle={productTitle}
          productImage={productImage}
          onClose={() => setModal(null)}
          onSaved={async ({ stock, closing, count }) => {
            await refresh({ stock });
            if (closing) {
              setModal(null);
              setNotice({
                kind: "success",
                text: `Saved ${count} variant${count === 1 ? "" : "s"}.`,
              });
            }
          }}
        />
      )}
      {modal?.type === "delete" && (
        <Modal
          title={`Delete ${selectedVariants.length} variant${selectedVariants.length === 1 ? "" : "s"}?`}
          onClose={() => !modal.busy && setModal(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setModal(null)}
                disabled={modal.busy}
                className={ghostButton}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                disabled={modal.busy || selectedVariants.length >= variants.length}
                className="h-9 rounded-full bg-red-600 px-5 text-[14px] leading-5 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {modal.busy ? "Deleting..." : `Delete ${selectedVariants.length}`}
              </button>
            </>
          }
        >
          <p className="text-[14px] leading-5 text-slate-700">
            These variants will be deleted. This can't be undone:
          </p>
          <ul className="mt-2 max-h-48 list-disc overflow-y-auto pl-5 text-[14px] leading-5 text-slate-800">
            {selectedVariants.map((v) => (
              <li key={v.id}>
                {variantName(v, options)}{" "}
                {v.sku && <span className="text-[12.5px] text-slate-500">({v.sku})</span>}
              </li>
            ))}
          </ul>
          {selectedVariants.length >= variants.length && (
            <p className="mt-2 text-[14px] leading-5 text-red-600">
              A product needs at least one variant. Leave one unselected.
            </p>
          )}
          <p className="mt-2 text-[12.5px] text-slate-500">
            Variants used by orders or with stock records can't be deleted; those are reported back.
          </p>
        </Modal>
      )}
      {modal?.type === "image" && (
        <Modal
          title="Variant image"
          onClose={() => setModal(null)}
          footer={
            <button type="button" onClick={() => setModal(null)} className={ghostButton}>
              Close
            </button>
          }
        >
          <p className="text-[14px] leading-5 text-slate-700">
            Variant images are not available yet.{" "}
            {modal.count > 1 && `This would apply to ${modal.count} variants. `}
            Product images are managed in Media above.
          </p>
        </Modal>
      )}
    </Card>
  );
}

export default VariantsSection;
