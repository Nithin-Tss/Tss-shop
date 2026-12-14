import { useState } from "react";
import Icon from "@/components/Icons";
import { apiPatch } from "@/lib/api";
import { useStoreCurrency } from "@/lib/formatPrice";
import {
  Modal,
  ghostButton,
  primaryButton,
  cellInput,
  blankOption,
} from "./AdminAddProductModalParts";
import {
  draftId,
  MAX_PRODUCT_OPTIONS,
  MAX_VARIANTS,
  comboKey,
  variantName,
  combinations,
  formatStorePrice,
} from "./AdminAddProductVariantUtils";

function OptionsEditor({
  productId,
  options,
  variants,
  startWithNew,
  onlyOption,
  onClose,
  onApplied,
}) {
  const storeCurrency = useStoreCurrency();
  const [opts, setOpts] = useState(() => [
    ...options.map((o) => ({
      id: draftId(),
      name: o.name,
      original: o.name,
      values: o.values.map((value) => ({ id: draftId(), value, original: value })),
      defaultValue: "",
    })),
    // startWithNew: the new option's name ("" for a blank one); focus goes to its first value once named
    ...(startWithNew != null
      ? [{ ...blankOption(), name: startWithNew, focus: startWithNew.trim() ? "value" : "name" }]
      : []),
  ]);
  const [step, setStep] = useState("edit");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(null); // { optionId, index }
  const changed =
    JSON.stringify(opts.map((o) => [o.name, o.values.map((v) => v.value)])) !==
    JSON.stringify(options.map((o) => [o.name, o.values]));

  const close = () => {
    if (saving) return;
    if (!changed || window.confirm("Discard your option changes?")) onClose();
  };

  const update = (optionId, change) =>
    setOpts((prev) => prev.map((o) => (o.id === optionId ? { ...o, ...change(o) } : o)));
  const moveValue = (optionId, from, to) =>
    update(optionId, (o) => {
      if (to < 0 || to >= o.values.length) return {};
      const values = [...o.values];
      const [item] = values.splice(from, 1);
      values.splice(to, 0, item);
      return { values };
    });

  // Problems that stop the preview, by field
  const problems = [];
  const names = new Set();
  opts.forEach((o, i) => {
    const name = o.name.trim();
    if (!name) problems.push(`Option ${i + 1} needs a name.`);
    else if (names.has(name.toLowerCase()))
      problems.push(`There are two options called "${name}".`);
    names.add(name.toLowerCase());
    const seen = new Set();
    if (!o.values.length) problems.push(`${name || `Option ${i + 1}`} needs at least one value.`);
    o.values.forEach((v) => {
      const value = v.value.trim();
      if (!value) problems.push(`${name || `Option ${i + 1}`} has a blank value.`);
      else if (seen.has(value.toLowerCase()))
        problems.push(`${name || `Option ${i + 1}`} has "${value}" more than once.`);
      seen.add(value.toLowerCase());
    });
    if (o.original == null && variants.length && !o.defaultValue)
      problems.push(`Choose which ${name || "new option"} value the existing variants get.`);
  });

  const plan = () => {
    const newOptions = opts.map((o) => ({
      name: o.name.trim(),
      values: o.values.map((v) => v.value.trim()),
    }));
    const kept = [];
    const removed = [];
    const taken = new Map();
    variants.forEach((v) => {
      const values = {};
      let why = null;
      opts.forEach((o) => {
        if (why) return;
        const name = o.name.trim();
        if (o.original == null) {
          values[name] = (o.values.find((x) => x.id === o.defaultValue)?.value || "").trim();
          return;
        }
        const current = v.options?.[o.original];
        const entry = o.values.find((x) => x.original != null && x.original === current);
        if (!entry)
          why = current ? `${o.original} "${current}" is removed` : `it has no ${o.original}`;
        else values[name] = entry.value.trim();
      });
      if (!why) {
        const key = comboKey(values, newOptions);
        if (taken.has(key)) why = `same options as ${variantName(taken.get(key), options)}`;
        else {
          taken.set(key, v);
          kept.push({ variant: v, values });
          return;
        }
      }
      removed.push({ variant: v, why });
    });
    const skus = new Set(variants.map((v) => (v.sku || "").toLowerCase()));
    const base = variants[0]?.sku || "SKU";
    const created = combinations(newOptions)
      .filter((combo) => !taken.has(comboKey(combo, newOptions)))
      .map((combo) => {
        const stem = `${base}-${Object.values(combo).join("-")}`
          .toUpperCase()
          .replace(/[^A-Z0-9-]+/g, "");
        let sku = stem;
        for (let n = 2; skus.has(sku.toLowerCase()); n += 1) sku = `${stem}-${n}`;
        skus.add(sku.toLowerCase());
        return { values: combo, sku };
      });
    return { newOptions, kept, removed, created };
  };

  const preview = step === "review" ? plan() : null;
  const total = preview ? preview.kept.length + preview.created.length : 0;
  const basePrice = variants[0]?.price ?? "0";

  const apply = async () => {
    if (saving || !preview) return;
    setSaving(true);
    setError("");
    // The complete list: every variant that stays plus the new ones. Only the confirmed removals are left out
    const res = await apiPatch(`/api/v1/catalog/products/${productId}/`, {
      options: preview.newOptions,
      variants: [
        ...preview.kept.map((k) => ({ id: k.variant.id, options: k.values })),
        ...preview.created.map((c) => ({ sku: c.sku, price: basePrice, options: c.values })),
      ],
    });
    setSaving(false);
    if (!res.ok) {
      setError(
        res.formError ||
          Object.values(res.fieldErrors || {})[0] ||
          res.error ||
          "The options couldn't be saved."
      );
      return;
    }
    onApplied(res.data);
  };

  const footer =
    step === "edit" ? (
      <>
        <button type="button" onClick={close} className={ghostButton}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirmDelete(false);
            setStep("review");
          }}
          disabled={!changed || problems.length > 0}
          className={primaryButton}
        >
          Review changes
        </button>
      </>
    ) : (
      <>
        <button
          type="button"
          onClick={() => setStep("edit")}
          disabled={saving}
          className={ghostButton}
        >
          Back
        </button>
        <button
          type="button"
          onClick={apply}
          disabled={
            saving || total > MAX_VARIANTS || (preview.removed.length > 0 && !confirmDelete)
          }
          className={primaryButton}
        >
          {saving ? "Saving..." : "Done"}
        </button>
      </>
    );

  return (
    <Modal
      title={step === "edit" ? "Edit options" : "Review variant changes"}
      onClose={close}
      footer={footer}
      wide
    >
      {step === "edit" ? (
        <div className="space-y-4">
          {/* onlyOption: "Edit" on one option shows just that option; the rest stay untouched in the data */}
          {opts.map((o, oi) =>
            onlyOption != null && o.original !== onlyOption && o.original != null ? null : (
              <div key={o.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-end gap-2">
                  <label className="block flex-1">
                    <span className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                      Option name
                    </span>
                    <input
                      value={o.name}
                      onChange={(e) => update(o.id, () => ({ name: e.target.value }))}
                      placeholder="e.g. Pack size"
                      autoFocus={o.focus === "name"}
                      className={cellInput}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setOpts((prev) => prev.filter((x) => x.id !== o.id))}
                    className="h-9 rounded-full px-3 text-[12.5px] font-semibold text-red-700 hover:bg-red-50"
                  >
                    Remove option
                  </button>
                </div>
                <p className="mt-3 mb-1 text-[12.5px] font-semibold text-slate-700">
                  Values{" "}
                  <span className="font-normal text-slate-500">
                    (drag, or use the arrows or Alt+↑/↓, to reorder)
                  </span>
                </p>
                <ul className="space-y-1.5">
                  {o.values.map((v, vi) => (
                    <li
                      key={v.id}
                      draggable
                      onDragStart={() => setDragging({ optionId: o.id, index: vi })}
                      onDragOver={(e) => dragging?.optionId === o.id && e.preventDefault()}
                      onDrop={() => {
                        if (dragging?.optionId === o.id) moveValue(o.id, dragging.index, vi);
                        setDragging(null);
                      }}
                      onDragEnd={() => setDragging(null)}
                      className="flex items-center gap-1.5"
                    >
                      <span aria-hidden className="cursor-grab select-none px-1 text-slate-400">
                        ⋮⋮
                      </span>
                      <input
                        value={v.value}
                        aria-label={`${o.name || `Option ${oi + 1}`} value ${vi + 1}`}
                        autoFocus={o.focus === "value" && vi === 0}
                        onChange={(e) =>
                          update(o.id, (opt) => ({
                            values: opt.values.map((x) =>
                              x.id === v.id ? { ...x, value: e.target.value } : x
                            ),
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                            e.preventDefault();
                            moveValue(o.id, vi, vi + (e.key === "ArrowUp" ? -1 : 1));
                          }
                        }}
                        className={cellInput}
                      />
                      <button
                        type="button"
                        onClick={() => moveValue(o.id, vi, vi - 1)}
                        disabled={vi === 0}
                        aria-label={`Move ${v.value || "value"} up`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <Icon name="arrow-up" className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveValue(o.id, vi, vi + 1)}
                        disabled={vi === o.values.length - 1}
                        aria-label={`Move ${v.value || "value"} down`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <Icon name="arrow-down" className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          update(o.id, (opt) => ({
                            values: opt.values.filter((x) => x.id !== v.id),
                            defaultValue: opt.defaultValue === v.id ? "" : opt.defaultValue,
                          }))
                        }
                        aria-label={`Remove ${v.value || "value"}`}
                        className="h-8 w-8 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() =>
                    update(o.id, (opt) => ({
                      values: [...opt.values, { id: draftId(), value: "", original: null }],
                    }))
                  }
                  className="mt-2 text-[12.5px] font-semibold text-charcoal-navy hover:underline"
                >
                  + Add value
                </button>
                {o.original == null && variants.length > 0 && (
                  <label className="mt-3 block">
                    <span className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                      Value for the {variants.length} existing variant
                      {variants.length === 1 ? "" : "s"}
                    </span>
                    <select
                      value={o.defaultValue}
                      onChange={(e) => update(o.id, () => ({ defaultValue: e.target.value }))}
                      className={cellInput}
                    >
                      <option value="">Choose a value</option>
                      {o.values
                        .filter((v) => v.value.trim())
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.value.trim()}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
              </div>
            )
          )}
          {opts.length < MAX_PRODUCT_OPTIONS && (
            <button
              type="button"
              onClick={() => setOpts((prev) => [...prev, blankOption()])}
              className="text-[14px] leading-5 font-semibold text-charcoal-navy hover:underline"
            >
              + Add another option
            </button>
          )}
          {problems.length > 0 && changed && (
            <ul role="alert" className="list-disc space-y-0.5 pl-5 text-[12.5px] text-red-600">
              {[...new Set(problems)].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-4 text-[14px] leading-5">
          <p className="text-slate-600">
            {preview.kept.length} variant{preview.kept.length === 1 ? "" : "s"} keep their ID, price
            and stock.
          </p>
          {preview.created.length > 0 && (
            <div>
              <p className="font-semibold text-slate-900">
                {preview.created.length} variant{preview.created.length === 1 ? "" : "s"} will be
                created
              </p>
              <p className="text-[12.5px] text-slate-500">
                Each gets the first variant's price ({formatStorePrice(basePrice, storeCurrency)})
                and the SKU shown, which you can change later. They start as Not tracked.
              </p>
              <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-slate-700">
                {preview.created.map((c) => (
                  <li key={c.sku}>
                    {Object.values(c.values).join(" / ") || "Default variant"}{" "}
                    <span className="text-[12.5px] text-slate-500">({c.sku})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview.removed.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="font-semibold text-red-800">
                <Icon name="alert" className="inline h-4 w-4" /> {preview.removed.length} variant
                {preview.removed.length === 1 ? "" : "s"} will be deleted
              </p>
              <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-red-800">
                {preview.removed.map((r) => (
                  <li key={r.variant.id}>
                    {variantName(r.variant, options)}{" "}
                    <span className="text-[12.5px]">({r.why})</span>
                  </li>
                ))}
              </ul>
              <label className="mt-2 flex items-center gap-2 text-[12.5px] font-medium text-red-900">
                <input
                  type="checkbox"
                  checked={confirmDelete}
                  onChange={(e) => setConfirmDelete(e.target.checked)}
                  className="h-4 w-4"
                />
                Delete these {preview.removed.length} variant
                {preview.removed.length === 1 ? "" : "s"}
              </label>
            </div>
          )}
          {total > MAX_VARIANTS && (
            <p role="alert" className="text-red-600">
              That would make {total} variants. A product can have at most {MAX_VARIANTS}.
            </p>
          )}
          {!preview.created.length && !preview.removed.length && (
            <p className="text-slate-600">
              No variants are created or deleted; only names and order change.
            </p>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-[14px] leading-5 text-red-600">
          {error}
        </p>
      )}
    </Modal>
  );
}

export default OptionsEditor;
