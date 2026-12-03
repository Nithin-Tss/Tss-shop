import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";

// Every change to one product's stock at one location: date, change, reason, who, new quantity
export function HistoryModal({ item, onClose }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiGet(
      `/api/v1/inventory/items/history/?variant=${item.variant}&location=${item.location}`
    ).then((res) => {
      if (!active) return;
      if (res.ok) setRows(res.data);
      else setError(res.error);
    });
    return () => {
      active = false;
    };
  }, [item.variant, item.location]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-modal-title"
        className="w-full max-w-2xl rounded-xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 id="history-modal-title" className="text-base font-semibold text-charcoal-navy">
            History · {item.title}
            {item.sku ? ` (${item.sku})` : ""}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-lg text-slate-600 hover:text-orange-600"
          >
            ×
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
          {error && <p className="px-5 py-4 text-sm text-orange-700">{error}</p>}
          {!rows && !error && <p className="px-5 py-4 text-sm text-slate-600">Loading…</p>}
          {rows && rows.length === 0 && (
            <p className="px-5 py-6 text-center text-sm text-slate-600">No changes recorded yet.</p>
          )}
          {rows && rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-5 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 text-right font-medium">Change</th>
                    <th className="px-3 py-2 font-medium">Reason</th>
                    <th className="px-3 py-2 font-medium">Who</th>
                    <th className="px-5 py-2 text-right font-medium">New quantity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((row) => (
                    <tr key={row.id} title={row.note || undefined}>
                      <td className="px-5 py-2 text-xs text-slate-600">
                        {new Date(row.created_at).toLocaleString()}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-medium ${
                          row.change < 0 ? "text-orange-700" : "text-charcoal-navy"
                        }`}
                      >
                        {row.change > 0 ? `+${row.change}` : row.change}
                      </td>
                      <td className="px-3 py-2">
                        {row.reason_label}
                        {row.note ? <span className="text-slate-600"> · {row.note}</span> : null}
                      </td>
                      <td className="px-3 py-2">{row.who}</td>
                      <td className="px-5 py-2 text-right font-medium">{row.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
