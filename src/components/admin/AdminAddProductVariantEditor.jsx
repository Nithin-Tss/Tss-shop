import { useEffect, useState } from "react";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { getActiveStore, getSession } from "@/lib/auth";
import { useStoreCurrency } from "@/lib/formatPrice";
import { Modal, ghostButton, primaryButton, cellInput, notYet } from "./AdminAddProductModalParts";
import { comboKey, variantName, isMoney, isWhole, isWeight } from "./AdminAddProductVariantUtils";

function VariantEditor({
  productId,
  variant,
  options,
  variants,
  locations,
  items,
  canSeeStock,
  canSetStock,
  onClose,
  onSaved,
}) {
  const storeCurrency = useStoreCurrency();
  // The store's weight unit (Settings > General), shown inside the Weight input
  const [weightUnit, setWeightUnit] = useState("kg");
  const storeId = getActiveStore(getSession())?.storeId;
  useEffect(() => {
    if (!storeId) return undefined;
    let cancelled = false;
    apiGet(`/api/v1/stores/${storeId}/`).then((res) => {
      const unit = res?.ok && (res.data?.weightUnit || res.data?.data?.weightUnit);
      if (!cancelled && unit) setWeightUnit(String(unit));
    });
    return () => {
      cancelled = true;
    };
  }, [storeId]);
  const [savedId, setSavedId] = useState(variant?.id || null);
  const start = variant || {};
  const initial = {
    options: Object.fromEntries(options.map((o) => [o.name, start.options?.[o.name] || ""])),
    price: start.price ?? variants[0]?.price ?? "",
    compareAt: start.compare_at_price ?? "",
    sku: start.sku || "",
    weight: start.weight && Number(start.weight) > 0 ? start.weight : "",
    continueSelling: Boolean(start.continue_selling),
  };
  const initialStock = Object.fromEntries(
    locations.map((l) => {
      const row = variant && items.find((i) => i.variant === variant.id && i.location === l.id);
      return [l.id, row ? String(row.available) : ""];
    })
  );
  const [form, setForm] = useState(initial);
  const [stock, setStock] = useState(initialStock);
  const [savedForm, setSavedForm] = useState(initial);
  const [savedStock, setSavedStock] = useState(initialStock);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [serverErrors, setServerErrors] = useState({});

  const set = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (serverErrors[key]) {
      setServerErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };
  const dirty = JSON.stringify([form, stock]) !== JSON.stringify([savedForm, savedStock]);
  const tracked = Boolean(variant) && items.some((i) => i.variant === variant.id);

  const errors = {};
  options.forEach((o) => {
    if (!form.options[o.name]) errors[o.name] = `Choose a ${o.name}.`;
  });
  if (options.length && !Object.keys(errors).length) {
    const key = comboKey(form.options, options);
    const clash = variants.find((v) => v.id !== savedId && comboKey(v.options, options) === key);
    if (clash) errors.combo = `${variantName(clash, options)} already exists.`;
  }
  if (!isMoney(form.price)) errors.price = "Enter a price, like 12.50.";
  if (form.compareAt !== "" && !isMoney(form.compareAt))
    errors.compareAt = "Enter a price, like 15.00.";
  if (!form.sku.trim()) errors.sku = "Enter a SKU.";
  if (form.weight !== "" && !isWeight(form.weight)) errors.weight = "Enter a weight of 0 or more.";
  Object.entries(stock).forEach(([loc, value]) => {
    if (value !== "" && !isWhole(value)) errors[`stock-${loc}`] = "Whole number of 0 or more.";
    if (value === "" && savedStock[loc] !== "")
      errors[`stock-${loc}`] = "Enter a number to keep this stock.";
  });

  const close = () => {
    if (saving) return;
    if (!dirty || window.confirm("Discard your changes to this variant?")) onClose();
  };

  const save = async () => {
    if (saving || Object.keys(errors).length) return;
    setSaving(true);
    setError("");
    const body = {};
    if (!savedId || form.price !== savedForm.price) body.price = form.price;
    if (!savedId || form.compareAt !== savedForm.compareAt)
      body.compare_at_price = form.compareAt === "" ? null : form.compareAt;
    if (!savedId || form.sku !== savedForm.sku) body.sku = form.sku.trim();
    if (!savedId || form.weight !== savedForm.weight)
      body.weight = form.weight === "" ? "0" : form.weight;
    if (!savedId || form.continueSelling !== savedForm.continueSelling)
      body.continue_selling = form.continueSelling;
    if (
      options.length &&
      (!savedId || comboKey(form.options, options) !== comboKey(savedForm.options, options))
    )
      body.options = form.options;

    let id = savedId;
    if (!id || Object.keys(body).length) {
      const res = id
        ? await apiPatch(`/api/v1/catalog/variants/${id}/`, body)
        : await apiPost("/api/v1/catalog/variants/", { product: productId, ...body });
      if (!res.ok) {
        const fe = res.fieldErrors || {};
        setSaving(false);
        setServerErrors({
          sku: fe.sku,
          price: fe.price,
          compareAt: fe.compare_at_price,
          weight: fe.weight,
        });
        setError(
          res.formError || Object.values(fe)[0] || res.error || "The variant couldn't be saved."
        );
        return;
      }
      id = res.data.id;
      setSavedId(id); // a retry updates this variant instead of creating another
      setSavedForm(form);
    }

    const failed = [];
    const nowSaved = { ...savedStock };
    for (const [loc, value] of Object.entries(stock)) {
      if (value === savedStock[loc] || value === "") continue;
      const res = await apiPost("/api/v1/inventory/items/set/", {
        variant: id,
        location: loc,
        available: Number(value),
        reason: "correction",
      });
      if (res.ok) nowSaved[loc] = value;
      else failed.push(`${locations.find((l) => l.id === loc)?.name}: ${res.error}`);
    }
    setSavedStock(nowSaved);
    setSaving(false);
    if (failed.length) {
      setError(`The variant was saved, but some stock wasn't: ${failed.join(" ")}`);
      onSaved({ keepOpen: true });
      return;
    }
    onSaved({});
  };

  const field = (label, key, input, help) => {
    const message = errors[key] || serverErrors[key];
    return (
      <label className="block">
        <span className="mb-1 block text-[12.5px] font-semibold text-slate-700">{label}</span>
        {input}
        {message ? (
          <span className="mt-1 block text-[12.5px] text-red-600">{message}</span>
        ) : (
          help && <span className="mt-1 block text-[12.5px] text-slate-500">{help}</span>
        )}
      </label>
    );
  };
  const disabledField = (label) => (
    <label className="block">
      <span className="mb-1 block text-[12.5px] font-semibold text-slate-700">{label}</span>
      <input disabled placeholder={notYet} className={`${cellInput} bg-slate-50 text-slate-400`} />
    </label>
  );

  return (
    <Modal
      title={
        savedId
          ? `Edit ${variantName({ ...start, options: savedForm.options, sku: savedForm.sku }, options)}`
          : "Add variant"
      }
      onClose={close}
      wide
      footer={
        <>
          {dirty && (
            <span className="mr-auto text-[12.5px] font-medium text-amber-700">
              ● Unsaved changes
            </span>
          )}
          <button type="button" onClick={close} disabled={saving} className={ghostButton}>
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty || Object.keys(errors).length > 0}
            className={primaryButton}
          >
            {saving ? "Saving..." : savedId ? "Save variant" : "Add variant"}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {options.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {options.map((o) =>
              field(
                o.name,
                o.name,
                <select
                  value={form.options[o.name]}
                  onChange={(e) => set("options", { ...form.options, [o.name]: e.target.value })}
                  className={cellInput}
                >
                  <option value="">Choose</option>
                  {o.values.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              )
            )}
            {errors.combo && (
              <p className="text-[12.5px] text-red-600 sm:col-span-3">{errors.combo}</p>
            )}
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {field(
            `Price (${storeCurrency || "—"})`,
            "price",
            <input
              value={form.price}
              onChange={(e) => set("price", e.target.value)}
              inputMode="decimal"
              className={cellInput}
            />
          )}
          {field(
            `Compare-at price (${storeCurrency || "—"})`,
            "compareAt",
            <input
              value={form.compareAt}
              onChange={(e) => set("compareAt", e.target.value)}
              inputMode="decimal"
              className={cellInput}
            />
          )}
          {disabledField("Cost per item")}
          {field(
            "SKU",
            "sku",
            <input
              value={form.sku}
              onChange={(e) => set("sku", e.target.value)}
              className={`${cellInput} ${errors.sku || serverErrors.sku ? "border-red-500 focus:border-red-500" : ""}`}
            />
          )}
          {disabledField("Barcode")}
          {field(
            "Weight",
            "weight",
            <div className="relative">
              <input
                value={form.weight}
                onChange={(e) => set("weight", e.target.value)}
                inputMode="decimal"
                className={`${cellInput} pr-12`}
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[14px] leading-5 text-slate-500">
                {weightUnit}
              </span>
            </div>,
            "In your store's weight unit"
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {disabledField("Image")}
          {disabledField("Physical product")}
          {disabledField("Publishing")}
        </div>
        <div className="rounded-xl border border-slate-200 p-4">
          <p className="text-[14px] leading-5 font-semibold text-slate-900">Inventory</p>
          <p className="mt-0.5 text-[12.5px] text-slate-500">
            {tracked
              ? "Tracked. Changes are recorded in the stock history as corrections."
              : "Not tracked yet. Enter a quantity at a location to start tracking it. Turning tracking off is not available yet."}
          </p>
          {canSeeStock ? (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {locations.map((l) =>
                field(
                  `Available at ${l.name}`,
                  `stock-${l.id}`,
                  <input
                    value={stock[l.id]}
                    onChange={(e) => setStock((prev) => ({ ...prev, [l.id]: e.target.value }))}
                    disabled={!canSetStock}
                    placeholder="Not stocked"
                    inputMode="numeric"
                    className={`${cellInput} disabled:bg-slate-50 disabled:text-slate-400`}
                  />
                )
              )}
              {!locations.length && (
                <p className="text-[12.5px] text-slate-500">No locations yet.</p>
              )}
            </div>
          ) : (
            <p className="mt-2 text-[12.5px] text-slate-500">
              Stock is managed by people with inventory access.
            </p>
          )}
          <label className="mt-3 flex items-center gap-2 text-[14px] leading-5 text-slate-800">
            <input
              type="checkbox"
              checked={form.continueSelling}
              onChange={(e) => set("continueSelling", e.target.checked)}
              className="h-4 w-4 accent-orange-600"
            />
            Continue selling when out of stock
          </label>
        </div>
        {error && (
          <p role="alert" className="text-[14px] leading-5 text-red-600">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

export default VariantEditor;
