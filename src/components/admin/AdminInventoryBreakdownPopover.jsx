import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet } from "@/lib/api";
import { UNAVAILABLE_REASONS, useClickOutside } from "./AdminInventoryHelpers";

// Breakdown popup for Unavailable (by reason, with a way to set stock aside or put it back) and
// Committed (by open order). kind: "unavailable" | "committed"
export function BreakdownPopover({ item, kind, canManage, onChange, onHistory, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState("damaged");
  const [busy, setBusy] = useState(false);
  const popoverRef = useRef(null);

  useClickOutside(popoverRef, onClose);

  const load = useCallback(async () => {
    const res = await apiGet(`/api/v1/inventory/items/${item.itemId}/breakdown/`);
    if (res.ok) setData(res.data);
    else setError(res.error);
  }, [item.itemId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load, item.unavailable, item.committed]);

  const move = async (amount, why, release) => {
    if (busy) return;
    setBusy(true);
    setError("");
    const message = await onChange({ quantity: amount, reason: why, release });
    setBusy(false);
    if (message) setError(message);
  };

  return (
    <div
      ref={popoverRef}
      className="absolute right-0 top-full mt-1.5 z-50 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-[0_6px_22px_rgba(24,24,27,0.16)] text-left text-xs text-charcoal-navy"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold text-[11px] text-slate-600">
          {kind === "unavailable" ? "Unavailable by reason" : "Committed by order"}
        </span>
        <button
          type="button"
          onClick={onHistory}
          className="text-xs font-medium text-violet-600 hover:underline"
        >
          View history
        </button>
      </div>

      {!data && !error && <p className="py-2 text-slate-600">Loading…</p>}

      {data && kind === "unavailable" && (
        <ul className="divide-y divide-slate-100">
          {data.unavailable.length === 0 && (
            <li className="py-2 text-slate-600">Nothing set aside.</li>
          )}
          {data.unavailable.map((row) => (
            <li key={row.reason} className="flex items-center justify-between py-1.5">
              <span>
                {UNAVAILABLE_REASONS[row.reason] || row.reason}: <b>{row.quantity}</b>
              </span>
              {canManage && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => move(row.quantity, row.reason, true)}
                  className="text-violet-600 hover:underline disabled:opacity-50"
                >
                  Put back
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {data && kind === "committed" && (
        <ul className="divide-y divide-slate-100">
          {data.committed.length === 0 && (
            <li className="py-2 text-slate-600">
              {item.committed > 0
                ? "These orders were placed before history was kept."
                : "No open orders."}
            </li>
          )}
          {data.committed.map((row) => (
            <li key={row.order} className="flex items-center justify-between py-1.5">
              <span>{row.order_number || "Order"}</span>
              <b>{row.quantity}</b>
            </li>
          ))}
        </ul>
      )}

      {kind === "unavailable" && canManage && (
        <div className="mt-2 flex items-center gap-2 border-t border-slate-100 pt-2">
          <input
            type="number"
            min={1}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            aria-label="Quantity to set aside"
            className="h-8 w-14 rounded-lg border border-slate-400 bg-white px-1.5 text-center text-sm outline-none focus:border-orange-600"
          />
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-8 flex-1 rounded-lg border border-slate-400 bg-white px-2 text-xs outline-none cursor-pointer"
          >
            {Object.entries(UNAVAILABLE_REASONS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => move(parseInt(quantity, 10) || 0, reason, false)}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium hover:bg-orange-600/90 hover:text-white transition disabled:opacity-50"
          >
            Set aside
          </button>
        </div>
      )}

      {error && <p className="mt-2 text-xs text-orange-700">{error}</p>}
    </div>
  );
}
