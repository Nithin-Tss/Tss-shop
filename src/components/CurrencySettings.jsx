import { useEffect, useMemo, useState } from "react";
import { apiGet, apiPatch } from "@/lib/api";

// apiPost/apiPut/apiPatch return { formError, fieldErrors } on failure, never `.error` — read the
// real server message from there instead of falling straight to a generic fallback string.
function apiErrorMessage(res, fallback) {
  return res.formError || Object.values(res.fieldErrors || {})[0] || fallback;
}

// Multi-currency storefront settings: which currencies shoppers may switch to. The admin itself always
// stays in the store's base currency; only the storefront converts.
export default function CurrencySettings({ storeId, baseCurrency, currencies, canEdit = true }) {
  const [enabled, setEnabled] = useState([]);
  const [on, setOn] = useState(false);
  const [markup, setMarkup] = useState("0");
  const [rated, setRated] = useState(new Set());
  const [autoRates, setAutoRates] = useState({});
  const [overrides, setOverrides] = useState({});
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let cancelled = false;
    apiGet(`/api/v1/stores/${storeId}/`).then((res) => {
      if (cancelled || !res.ok) return;
      setOn(Boolean(res.data.multiCurrencyEnabled));
      setEnabled(res.data.enabledCurrencies || []);
      setMarkup(String(res.data.fxMarkupPercent ?? "0"));
      setRated(new Set(res.data.rateCurrencies || []));
      setAutoRates(res.data.fxAutoRates || {});
      setOverrides(res.data.fxRateOverrides || {});
    });
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return currencies.filter(
      (c) => c.code !== baseCurrency && (!q || `${c.code} ${c.name}`.toLowerCase().includes(q))
    );
  }, [currencies, baseCurrency, query]);

  const storefrontList = [
    baseCurrency,
    ...(on ? enabled.filter((c) => c !== baseCurrency && (rated.has(c) || overrides[c])) : []),
  ];

  const toggle = (code) =>
    setEnabled((list) => (list.includes(code) ? list.filter((c) => c !== code) : [...list, code]));

  const setOverride = (code, value) => setOverrides((map) => ({ ...map, [code]: value }));

  const save = async () => {
    setSaving(true);
    setMessage(null);
    const res = await apiPatch(`/api/v1/stores/${storeId}/`, {
      // The default currency dropdown sits right above this button, so saving here saves it too
      ...(baseCurrency ? { currency: baseCurrency } : {}),
      multiCurrencyEnabled: on,
      enabledCurrencies: enabled,
      fxMarkupPercent: markup === "" ? "0" : markup,
      fxRateOverrides: Object.fromEntries(
        enabled
          .filter((code) => (overrides[code] ?? "") !== "")
          .map((code) => [code, overrides[code]])
      ),
    });
    setSaving(false);
    setMessage(
      res.ok
        ? { type: "ok", text: "Currency settings saved." }
        : { type: "error", text: apiErrorMessage(res, "Could not save currency settings.") }
    );
  };

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-4">
      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium text-slate-800">
        Let shoppers switch currency
        <input
          type="checkbox"
          checked={on}
          disabled={!canEdit}
          onChange={(e) => setOn(e.target.checked)}
        />
      </label>

      <p className="text-sm text-slate-500" data-testid="storefront-displays-in">
        Storefront displays in: <strong>{storefrontList.join(", ")}</strong>. Your admin always
        shows {baseCurrency}; shoppers are charged in {baseCurrency}, and other currencies are
        estimates.
      </p>

      {on && (
        <>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search currencies"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
          />

          <ul className="max-h-56 divide-y divide-slate-100 overflow-auto rounded-lg border border-slate-200">
            {shown.map((c) => {
              const hasOverride = Boolean(overrides[c.code]);
              const usable = rated.has(c.code) || hasOverride;
              return (
                <li key={c.code} className="px-3 py-2">
                  <label
                    className={`flex items-center gap-3 text-sm ${usable ? "cursor-pointer" : "text-slate-400"}`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled.includes(c.code)}
                      disabled={!canEdit}
                      onChange={() => toggle(c.code)}
                    />
                    <span className="font-medium">{c.code}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {c.name} ({c.symbol})
                    </span>
                    {!usable && (
                      <span className="text-xs">Rate unavailable, hidden from shoppers</span>
                    )}
                  </label>
                  {enabled.includes(c.code) && (
                    <label className="mt-1 flex items-center gap-2 pl-7 text-xs text-slate-500">
                      Manual rate
                      <input
                        type="number"
                        min="0.0001"
                        step="0.0001"
                        value={overrides[c.code] ?? ""}
                        disabled={!canEdit}
                        placeholder={autoRates[c.code] ? `auto: ${autoRates[c.code]}` : "none"}
                        onChange={(e) => setOverride(c.code, e.target.value)}
                        className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-sm text-slate-800"
                      />
                    </label>
                  )}
                </li>
              );
            })}
          </ul>

          <label className="block text-sm text-slate-800">
            Markup on converted prices (%)
            <input
              type="number"
              min="0"
              max="50"
              step="0.01"
              value={markup}
              disabled={!canEdit}
              onChange={(e) => setMarkup(e.target.value)}
              className="ml-3 w-24 rounded-lg border border-slate-300 px-2 py-1 text-sm"
            />
          </label>
        </>
      )}

      {message && (
        <p className={`text-sm ${message.type === "ok" ? "text-green-700" : "text-red-600"}`}>
          {message.text}
        </p>
      )}

      {canEdit && (
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="h-10 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white transition hover:bg-orange-600/90 disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save currency settings"}
        </button>
      )}
    </div>
  );
}
