import { useState, useEffect } from "react";
import Icon from "@/components/Icons";
import { apiPatch, apiPost } from "@/lib/api";
import { useStoreCurrency } from "@/lib/formatPrice";
import { Modal, ghostButton, outlineButton, primaryButton } from "./AdminAddProductModalParts";
import { variantName, isMoney, isWhole, isWeight } from "./AdminAddProductVariantUtils";

const BULK_FIELD_COLUMNS = [
  { key: "price", label: "Price", group: "Pricing" },
  { key: "compare_at_price", label: "Compare-at price", group: "Pricing" },
  { key: "sku", label: "SKU", group: "Inventory" },
  { key: "continue_selling", label: "Continue selling", group: "Inventory" },
  { key: "weight", label: "Weight", group: "Shipping" },
];
const BULK_COLUMN_GROUPS = [
  "General",
  "Pricing",
  "Inventory",
  "Shipping",
  "Quantities by location",
  "Publishing",
];
const BULK_NOT_AVAILABLE_BY_GROUP = {
  Pricing: ["Cost per item", "Charge taxes", "Unit price"],
  Inventory: ["Barcodes", "Track quantity", "Bin names"],
  Shipping: [
    "Package",
    "Packed dimensions",
    "Physical product",
    "Harmonized system code",
    "Country of origin",
  ],
  Publishing: ["Sales channels"],
};
function bulkError(key, value) {
  if (key === "price") return isMoney(value) ? "" : "Enter a price, like 12.50.";
  if (key === "compare_at_price")
    return value === "" || isMoney(value) ? "" : "Enter a price or leave it empty.";
  if (key === "sku") return value.trim() ? "" : "Enter a SKU.";
  if (key === "continue_selling") return "";
  if (key === "weight")
    return value === "" || isWeight(value) ? "" : "Enter a weight of 0 or more.";
  return value === "" || isWhole(value) ? "" : "Whole number of 0 or more.";
}

// Spreadsheet-style editor for the selected variants only
function BulkEditor({
  rows,
  options,
  locations,
  location,
  items,
  canSetStock,
  productTitle,
  productImage,
  onClose,
  onSaved,
}) {
  const storeCurrency = useStoreCurrency();
  const stockColumns = canSetStock
    ? locations.flatMap((l) => [
        {
          key: `avail-${l.id}`,
          label: `${l.name} - Available`,
          locationId: l.id,
          group: "Quantities by location",
        },
        {
          key: `onhand-${l.id}`,
          label: `${l.name} - On hand`,
          locationId: l.id,
          group: "Quantities by location",
          readOnly: true,
        },
      ])
    : [];
  const allColumns = [...BULK_FIELD_COLUMNS, ...stockColumns];
  const isAvailCol = (key) => key.startsWith("avail-");
  const isOnHandCol = (key) => key.startsWith("onhand-");
  const locIdOf = (key) => key.slice(key.indexOf("-") + 1);
  const isNumericCol = (key) =>
    key === "price" ||
    key === "compare_at_price" ||
    key === "weight" ||
    isAvailCol(key) ||
    isOnHandCol(key);
  const TITLE_COL_WIDTH = 400;
  const colWidthFor = (key) => {
    if (key === "price") return 180;
    if (key === "sku") return 400;
    if (isAvailCol(key) || isOnHandCol(key)) return 260;
    return 180;
  };

  const [pickedColumns, setColumns] = useState(() => {
    const base = ["price", "sku"];
    const preferredAvail =
      stockColumns.find((c) => c.locationId === location && isAvailCol(c.key)) ||
      stockColumns.find((c) => isAvailCol(c.key));
    const preferredOnHand =
      stockColumns.find((c) => c.locationId === location && isOnHandCol(c.key)) ||
      stockColumns.find((c) => isOnHandCol(c.key));
    if (preferredAvail) base.push(preferredAvail.key);
    if (preferredOnHand) base.push(preferredOnHand.key);
    return base;
  });
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const [columnSearch, setColumnSearch] = useState("");
  const matchesSearch = (label) => label.toLowerCase().includes(columnSearch.trim().toLowerCase());

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    if (!columnsMenuOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && setColumnsMenuOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [columnsMenuOpen]);

  const titleLabel = (v) => {
    const values = options.map((o) => v.options?.[o.name]).filter(Boolean);
    const variantPart = values.length ? values.join(" / ") : "Default variant";
    return `${productTitle || "Untitled product"} - ${variantPart}`;
  };

  const [edits, setEdits] = useState({}); // { [variantId]: { [column]: value } }
  const [range, setRange] = useState(null); // { anchor: [row, col], focus: [row, col] }
  const [extraCells, setExtraCells] = useState([]); // [[row, col], ...] from Ctrl/Alt-click
  const [mouseDown, setMouseDown] = useState(false);
  const [focusedCell, setFocusedCell] = useState(null); // "r-c" of the cell currently focused
  const [step, setStep] = useState("edit"); // "edit" | "confirm"
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);

  const trackedVariant = (v) => items.some((i) => i.variant === v.id);
  const original = (v, key) => {
    if (isAvailCol(key)) {
      const row = items.find((i) => i.variant === v.id && i.location === locIdOf(key));
      return row ? String(row.available) : "";
    }
    if (isOnHandCol(key)) {
      const row = items.find((i) => i.variant === v.id && i.location === locIdOf(key));
      return row && row.on_hand != null ? String(row.on_hand) : "";
    }
    if (key === "compare_at_price") return v.compare_at_price ?? "";
    if (key === "weight") return v.weight && Number(v.weight) > 0 ? v.weight : "";
    if (key === "continue_selling") return v.continue_selling ? "true" : "false";
    return v[key] ?? "";
  };
  const valueOf = (v, key) => edits[v.id]?.[key] ?? original(v, key);
  const setCell = (prev, v, key, value) => {
    const next = { ...prev, [v.id]: { ...prev[v.id] } };
    if (value === original(v, key)) delete next[v.id][key];
    else next[v.id][key] = value;
    if (!Object.keys(next[v.id]).length) delete next[v.id];
    return next;
  };
  const changedCount = Object.values(edits).reduce((n, row) => n + Object.keys(row).length, 0);
  const problems = [];
  rows.forEach((v) =>
    Object.entries(edits[v.id] || {}).forEach(([key, value]) => {
      const message = bulkError(key, value);
      if (message)
        problems.push({ id: v.id, key, message: `${variantName(v, options)}: ${message}` });
    })
  );
  // A hidden column can still hold an invalid edit (e.g. it was hidden after the error appeared);
  // bring it back into view so the error is visible, rather than failing silently.
  const hiddenProblemKeys = [...new Set(problems.map((p) => p.key))].filter(
    (k) => !pickedColumns.includes(k)
  );
  const columns = hiddenProblemKeys.length
    ? [...pickedColumns, ...hiddenProblemKeys]
    : pickedColumns;
  const shownColumns = allColumns.filter((c) => columns.includes(c.key));

  const inRange = (r, c) => {
    if (!range) return false;
    const [r1, c1] = range.anchor;
    const [r2, c2] = range.focus;
    return (
      r >= Math.min(r1, r2) &&
      r <= Math.max(r1, r2) &&
      c >= Math.min(c1, c2) &&
      c <= Math.max(c1, c2)
    );
  };
  const isExtra = (r, c) => extraCells.some(([rr, cc]) => rr === r && cc === c);
  const isSelected = (r, c) => inRange(r, c) || isExtra(r, c);
  const selectedCells = () => {
    const map = new Map();
    if (range) {
      const [r1, c1] = range.anchor;
      const [r2, c2] = range.focus;
      for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r += 1)
        for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c += 1) map.set(`${r}-${c}`, [r, c]);
    }
    extraCells.forEach(([r, c]) => map.set(`${r}-${c}`, [r, c]));
    return [...map.values()];
  };
  const focusCell = (r, c) => document.querySelector(`[data-bulk-cell="${r}-${c}"]`)?.focus();

  // Typing in the active cell updates every other selected cell in the same column
  const editCell = (r, c, value) => {
    const col = shownColumns[c];
    if (!col || isOnHandCol(col.key)) return;
    const targets = isSelected(r, c) ? selectedCells().filter(([, cc]) => cc === c) : [[r, c]];
    setEdits((prev) => {
      let next = prev;
      targets.forEach(([rr]) => {
        const v = rows[rr];
        if (v && !(isAvailCol(col.key) && !trackedVariant(v)))
          next = setCell(next, v, col.key, value);
      });
      return next;
    });
  };

  const paste = (e, r, c) => {
    const text = e.clipboardData.getData("text");
    if (!/[\t\n]/.test(text.trim())) return; // one value: the input handles it
    e.preventDefault();
    const grid = text
      .replace(/\r/g, "")
      .replace(/\n$/, "")
      .split("\n")
      .map((line) => line.split("\t"));
    setEdits((prev) => {
      let next = prev;
      grid.forEach((line, dr) =>
        line.forEach((value, dc) => {
          const v = rows[r + dr];
          const col = shownColumns[c + dc];
          if (v && col && !isOnHandCol(col.key) && !(isAvailCol(col.key) && !trackedVariant(v)))
            next = setCell(next, v, col.key, value.trim());
        })
      );
      return next;
    });
  };

  const close = () => {
    if (saving) return;
    if (!changedCount || window.confirm("Discard your bulk edits?")) onClose();
  };

  // Saves only the edited fields, one variant at a time; failed rows keep their edits so a
  // retry only touches them (succeeded rows are pruned from `edits` below)
  const doSave = async () => {
    setSaving(true);
    const saved = [];
    const failed = [];
    let stockSaved = false;
    for (const v of rows) {
      const rowEdits = edits[v.id];
      if (!rowEdits) continue;
      const body = {};
      Object.entries(rowEdits).forEach(([key, value]) => {
        if (isAvailCol(key) || isOnHandCol(key)) return;
        if (key === "compare_at_price") body[key] = value === "" ? null : value;
        else if (key === "weight") body[key] = value === "" ? "0" : value;
        else if (key === "continue_selling") body[key] = value === "true";
        else body[key] = key === "sku" ? value.trim() : value;
      });
      let message = "";
      if (Object.keys(body).length) {
        const res = await apiPatch(`/api/v1/catalog/variants/${v.id}/`, body);
        if (!res.ok)
          message = res.formError || Object.values(res.fieldErrors || {})[0] || res.error;
      }
      if (!message) {
        const stockKeys = Object.keys(rowEdits).filter(isAvailCol);
        for (const key of stockKeys) {
          const value = rowEdits[key];
          if (value === "") continue;
          const locId = locIdOf(key);
          const res = await apiPost("/api/v1/inventory/items/set/", {
            variant: v.id,
            location: locId,
            available: Number(value),
            reason: "correction",
          });
          if (res.ok) stockSaved = true;
          else {
            message = `Stock failed: ${res.error}`;
            break;
          }
        }
      }
      if (message) failed.push({ id: v.id, name: variantName(v, options), message });
      else saved.push(v.id);
    }
    setEdits((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([id]) => !saved.includes(id)))
    );
    setSaving(false);
    setStep("edit");
    setResult({ saved: saved.length, failed });
    await onSaved({ stock: stockSaved, closing: !failed.length, count: saved.length });
  };

  const openConfirm = () => {
    if (saving || !changedCount || problems.length) return;
    setResult(null);
    setStep("confirm");
  };
  const retryFailed = () => doSave();

  if (step === "confirm") {
    const changes = [];
    rows.forEach((v) => {
      const rowEdits = edits[v.id];
      if (!rowEdits) return;
      Object.entries(rowEdits).forEach(([key, value]) => {
        const col = allColumns.find((c) => c.key === key);
        changes.push({
          id: `${v.id}-${key}`,
          variant: variantName(v, options),
          label: col?.label || key,
          from: original(v, key) || "(empty)",
          to: value || "(empty)",
        });
      });
    });
    return (
      <Modal
        title="Review changes"
        onClose={close}
        wide
        footer={
          <>
            <button
              type="button"
              onClick={() => setStep("edit")}
              disabled={saving}
              className={ghostButton}
            >
              Back
            </button>
            <button type="button" onClick={doSave} disabled={saving} className={primaryButton}>
              {saving ? "Saving..." : "Save changes"}
            </button>
          </>
        }
      >
        <p className="mb-3 text-[14px] leading-5 text-slate-600">
          {changes.length} change{changes.length === 1 ? "" : "s"} across{" "}
          {Object.keys(edits).length} variant{Object.keys(edits).length === 1 ? "" : "s"}.
        </p>
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 text-[14px] leading-5">
          {changes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="text-slate-700">
                {c.variant} <span className="text-slate-400">·</span> {c.label}
              </span>
              <span className="font-medium text-slate-900">
                {c.from} <span className="text-slate-400">→</span> {c.to}
              </span>
            </li>
          ))}
        </ul>
      </Modal>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white">
      <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-2.5">
        <button
          type="button"
          onClick={close}
          disabled={saving}
          className={`${ghostButton} inline-flex items-center gap-1.5`}
        >
          <Icon name="arrow-left" className="h-3.5 w-3.5" /> Back
        </button>
        <h2 className="text-[14px] leading-5 font-semibold text-slate-900">
          Editing {rows.length} variant{rows.length === 1 ? "" : "s"}
        </h2>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-[12.5px] text-slate-500">
            {changedCount
              ? `${changedCount} changed cell${changedCount === 1 ? "" : "s"}`
              : "No changes yet"}
          </span>
          <div className="relative">
            <button
              type="button"
              onClick={() => setColumnsMenuOpen((v) => !v)}
              aria-expanded={columnsMenuOpen}
              className={outlineButton}
            >
              Columns
            </button>
            {columnsMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setColumnsMenuOpen(false)} />
                <div
                  role="dialog"
                  aria-label="Columns"
                  className="fixed inset-y-0 right-0 z-50 flex w-80 flex-col border-l border-slate-200 bg-white shadow-xl"
                >
                  <div className="border-b border-slate-200 p-3">
                    <input
                      type="text"
                      value={columnSearch}
                      onChange={(e) => setColumnSearch(e.target.value)}
                      placeholder="Search fields"
                      autoFocus
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-[14px] leading-5 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
                    />
                  </div>
                  <div className="flex-1 overflow-y-auto p-2">
                    {BULK_COLUMN_GROUPS.map((group) => {
                      const groupColumns = allColumns.filter(
                        (c) => c.group === group && matchesSearch(c.label)
                      );
                      const disabledLabels = (BULK_NOT_AVAILABLE_BY_GROUP[group] || []).filter(
                        matchesSearch
                      );
                      const showTitleRow = group === "General" && matchesSearch("Title");
                      if (!groupColumns.length && !disabledLabels.length && !showTitleRow)
                        return null;
                      return (
                        <div key={group} className="mb-2">
                          <p className="px-2 pb-1 pt-2 text-[12px] font-semibold uppercase text-slate-400">
                            {group}
                          </p>
                          {showTitleRow && (
                            <label className="flex items-center gap-2 rounded-lg px-2 py-1.5 opacity-80">
                              <input type="checkbox" checked disabled className="h-3.5 w-3.5" />
                              <span className="text-[14px] leading-5 text-slate-800">Title</span>
                            </label>
                          )}
                          {groupColumns.map((c) => (
                            <label
                              key={c.key}
                              className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50"
                            >
                              <input
                                type="checkbox"
                                checked={columns.includes(c.key)}
                                onChange={(e) =>
                                  setColumns((prev) =>
                                    e.target.checked
                                      ? [...prev, c.key]
                                      : prev.filter((k) => k !== c.key)
                                  )
                                }
                                className="h-3.5 w-3.5 accent-orange-600"
                              />
                              <span className="text-[14px] leading-5 text-slate-800">
                                {c.label}
                              </span>
                            </label>
                          ))}
                          {disabledLabels.map((label) => (
                            <label
                              key={label}
                              className="flex items-center gap-2 rounded-lg px-2 py-1.5 opacity-50"
                            >
                              <input type="checkbox" disabled className="h-3.5 w-3.5" />
                              <span className="text-[14px] leading-5 text-slate-600">
                                {label} (Not available yet)
                              </span>
                            </label>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={openConfirm}
            disabled={saving || !changedCount || problems.length > 0}
            className={primaryButton}
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>

      {canSetStock && !stockColumns.length && (
        <p className="border-b border-slate-200 px-4 py-1.5 text-[12.5px] text-slate-500">
          No locations to show stock for.
        </p>
      )}
      {problems.length > 0 && (
        <p className="border-b border-red-200 bg-red-50 px-4 py-1.5 text-[12.5px] font-semibold text-red-600">
          Update the invalid values, then save again.
        </p>
      )}

      <div
        className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-x-contain"
        style={{ scrollPaddingLeft: TITLE_COL_WIDTH }}
        onMouseUp={() => setMouseDown(false)}
      >
        <table
          className="border-collapse text-[14px] leading-5"
          style={{ width: "max-content", tableLayout: "fixed" }}
        >
          <colgroup>
            <col style={{ width: TITLE_COL_WIDTH }} />
            {shownColumns.map((c) => (
              <col key={c.key} style={{ width: colWidthFor(c.key) }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-20 h-9 whitespace-nowrap border border-slate-200 border-r-2 border-r-slate-300 bg-slate-50 px-3 text-left font-semibold text-slate-900">
                Title
              </th>
              {shownColumns.map((c) => (
                <th
                  key={c.key}
                  className={`sticky top-0 z-10 h-9 whitespace-nowrap border border-slate-200 bg-slate-50 px-2 font-semibold text-slate-900 ${isNumericCol(c.key) ? "text-right" : "text-left"}`}
                >
                  {c.key === "price" ? (
                    <>
                      Price{" "}
                      <span className="font-normal text-slate-400">{storeCurrency || "—"}</span>
                    </>
                  ) : (
                    c.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((v, r) => (
              <tr key={v.id}>
                <td className="sticky left-0 z-[5] h-9 whitespace-nowrap border border-slate-200 border-r-2 border-r-slate-300 bg-white px-3">
                  <div className="flex items-center gap-2">
                    {productImage ? (
                      <img
                        src={productImage}
                        alt=""
                        className="h-6 w-6 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <div className="h-6 w-6 shrink-0 rounded bg-slate-100" aria-hidden="true" />
                    )}
                    <span className="min-w-0 truncate text-slate-500">{titleLabel(v)}</span>
                  </div>
                </td>
                {shownColumns.map((col, c) => {
                  const isAvail = isAvailCol(col.key);
                  const isOnHand = isOnHandCol(col.key);
                  if ((isAvail || isOnHand) && !trackedVariant(v)) {
                    return (
                      <td
                        key={col.key}
                        className="h-9 border border-slate-200 px-2 text-center text-slate-400"
                      >
                        -
                      </td>
                    );
                  }
                  const value = valueOf(v, col.key);
                  const edited = edits[v.id] && col.key in edits[v.id];
                  const message = edited ? bulkError(col.key, value) : "";
                  const cellKey = `${r}-${c}`;
                  const isFocused = focusedCell === cellKey;
                  const showArrow = isAvail && edited && !isFocused;
                  const from = Number(original(v, col.key) || 0);
                  const to = Number(value || 0);
                  const selected = isSelected(r, c);
                  return (
                    <td
                      key={col.key}
                      className={`relative h-9 border border-slate-200 p-0 ${selected ? "bg-blue-50" : ""} ${isFocused ? "ring-2 ring-inset ring-blue-600" : selected ? "ring-1 ring-inset ring-blue-200" : ""}`}
                    >
                      {isOnHand ? (
                        <input
                          data-bulk-cell={cellKey}
                          value={value}
                          readOnly
                          aria-label={`${col.label} for ${titleLabel(v)}`}
                          className="h-full w-full border-0 bg-transparent px-2 text-right text-slate-500 outline-none"
                        />
                      ) : col.key === "continue_selling" ? (
                        <select
                          data-bulk-cell={cellKey}
                          value={value || "false"}
                          aria-label={`${col.label} for ${titleLabel(v)}`}
                          onChange={(e) => editCell(r, c, e.target.value)}
                          onMouseDown={(e) => startSelect(e, r, c)}
                          onFocus={() => onCellFocus(r, c)}
                          onBlur={() => setFocusedCell(null)}
                          className={`h-full w-full border-0 px-2 text-slate-900 outline-none ${edited ? "bg-amber-50" : "bg-transparent"}`}
                        >
                          <option value="false">No</option>
                          <option value="true">Yes</option>
                        </select>
                      ) : (
                        <input
                          data-bulk-cell={cellKey}
                          value={showArrow ? `${from} → ${to}` : value}
                          readOnly={showArrow}
                          aria-label={`${col.label} for ${titleLabel(v)}`}
                          aria-invalid={Boolean(message)}
                          title={message || undefined}
                          placeholder={isAvail ? "Not stocked" : ""}
                          onChange={(e) => editCell(r, c, e.target.value)}
                          onMouseDown={(e) => startSelect(e, r, c)}
                          onMouseEnter={() => onCellMouseEnter(r, c)}
                          onFocus={() => onCellFocus(r, c)}
                          onBlur={() => setFocusedCell(null)}
                          onPaste={(e) => paste(e, r, c)}
                          onKeyDown={(e) => onCellKeyDown(e, r, c)}
                          className={`h-full w-full border-0 px-2 text-slate-900 outline-none ${isNumericCol(col.key) ? "text-right" : ""} ${edited ? "bg-amber-50" : "bg-transparent"} ${message ? "text-red-600" : ""} ${showArrow ? (to > from ? "text-emerald-700" : to < from ? "text-red-700" : "") : ""}`}
                        />
                      )}
                      {edited && !showArrow && (
                        <span
                          aria-hidden
                          className="pointer-events-none absolute right-1 top-0.5 text-[11px] text-amber-600"
                        >
                          ●
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(problems.length > 0 || result) && (
        <div className="max-h-40 overflow-y-auto border-t border-slate-200 px-4 py-2 text-[12.5px]">
          {problems.length > 0 && (
            <ul role="alert" className="list-disc space-y-0.5 pl-5 text-red-600">
              {problems.map((p) => (
                <li key={`${p.id}-${p.key}`}>{p.message}</li>
              ))}
            </ul>
          )}
          {result && (
            <div role="status" className="text-[14px] leading-5">
              <p className="text-emerald-700">
                {result.saved} variant{result.saved === 1 ? "" : "s"} saved.
              </p>
              {result.failed.length > 0 && (
                <>
                  <p className="mt-1 font-semibold text-red-700">
                    {result.failed.length} failed. Their edits are kept so you can fix them:
                  </p>
                  <ul className="list-disc pl-5 text-red-700">
                    {result.failed.map((f) => (
                      <li key={f.id}>
                        {f.name}: {f.message}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={retryFailed}
                    disabled={saving}
                    className={`${outlineButton} mt-2`}
                  >
                    {saving ? "Retrying..." : `Retry ${result.failed.length} failed`}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  function startSelect(e, r, c) {
    setMouseDown(true);
    if (e.ctrlKey || e.metaKey || e.altKey) {
      e.preventDefault();
      setExtraCells((prev) =>
        prev.some(([rr, cc]) => rr === r && cc === c)
          ? prev.filter(([rr, cc]) => !(rr === r && cc === c))
          : [...prev, [r, c]]
      );
      return;
    }
    setExtraCells([]);
    setRange((prev) =>
      e.shiftKey && prev ? { ...prev, focus: [r, c] } : { anchor: [r, c], focus: [r, c] }
    );
  }
  function onCellMouseEnter(r, c) {
    if (mouseDown) setRange((prev) => prev && { ...prev, focus: [r, c] });
  }
  function onCellFocus(r, c) {
    setFocusedCell(`${r}-${c}`);
    if (!mouseDown)
      setRange((prev) => (prev && inRange(r, c) ? prev : { anchor: [r, c], focus: [r, c] }));
    const el = document.querySelector(`[data-bulk-cell="${r}-${c}"]`);
    if (el) {
      const reduced =
        window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: reduced ? "auto" : "smooth",
      });
    }
  }
  function onCellKeyDown(e, r, c) {
    if (e.key === "Enter") {
      e.preventDefault();
      focusCell(r + (e.shiftKey ? -1 : 1), c);
    } else if (e.key === "ArrowDown" && !e.shiftKey) {
      e.preventDefault();
      focusCell(r + 1, c);
    } else if (e.key === "ArrowUp" && !e.shiftKey) {
      e.preventDefault();
      focusCell(r - 1, c);
    } else if (e.key === "ArrowLeft" && !e.shiftKey && e.target.selectionStart === 0) {
      e.preventDefault();
      focusCell(r, c - 1);
    } else if (
      e.key === "ArrowRight" &&
      !e.shiftKey &&
      e.target.selectionStart === e.target.value.length
    ) {
      e.preventDefault();
      focusCell(r, c + 1);
    }
  }
}

export default BulkEditor;
