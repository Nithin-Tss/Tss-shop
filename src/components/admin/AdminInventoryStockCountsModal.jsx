import { useState } from "react";
import { CheckSquare, Download } from "lucide-react";
import Icon from "@/components/Icons";

// Shopify-style Stock Counts Modal
export function StockCountsModal({ items, locations, onClose, onStartCount }) {
  const [downloading, setDownloading] = useState(false);

  // Computed metrics
  const totalItems = items.length;
  const totalOnHand = items.reduce((sum, item) => {
    return sum + (item.available || 0) + (item.committed || 0) + (item.unavailable || 0);
  }, 0);
  const outOfStockCount = items.filter((i) => (i.available || 0) <= 0).length;
  const inStockCount = items.filter((i) => (i.available || 0) > 0).length;

  const handleDownloadSheet = () => {
    if (!items.length) return;
    setDownloading(true);
    const headers = [
      "Product Name",
      "SKU",
      "Location",
      "Available Quantity",
      "On Hand Quantity",
      "Physical Count (Audit)",
      "Discrepancy (+/-)",
      "Notes",
    ];

    const rows = items.map((item) => {
      const onHand = (item.available || 0) + (item.committed || 0) + (item.unavailable || 0);
      return [
        `"${(item.title || "").replace(/"/g, '""')}"`,
        `"${item.sku || ""}"`,
        `"${(item.locationName || locations[0]?.name || "Primary Location").replace(/"/g, '""')}"`,
        item.available ?? 0,
        onHand,
        "",
        "",
        "",
      ].join(",");
    });

    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `inventory_stock_count_sheet_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloading(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-counts-title"
        className="w-full max-w-2xl rounded-xl bg-white shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-charcoal-navy">
              <CheckSquare className="h-4 w-4" strokeWidth={2} />
            </div>
            <div>
              <h2 id="stock-counts-title" className="text-base font-semibold text-charcoal-navy">
                Stock counts
              </h2>
              <p className="text-xs text-slate-600">
                Audit and reconcile physical inventory across locations
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-orange-600 transition cursor-pointer"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
              <span className="block text-xl font-bold text-charcoal-navy">{totalItems}</span>
              <span className="text-xs text-slate-600">Total items</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
              <span className="block text-xl font-bold text-charcoal-navy">{totalOnHand}</span>
              <span className="text-xs text-slate-600">Units on hand</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
              <span className="block text-xl font-bold text-violet-600">{inStockCount}</span>
              <span className="text-xs text-slate-600">In stock</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
              <span className="block text-xl font-bold text-orange-700">{outOfStockCount}</span>
              <span className="text-xs text-slate-600">Out of stock</span>
            </div>
          </div>

          {/* Locations Section */}
          <div className="rounded-xl border border-slate-200 p-4 bg-white">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Locations ({locations.length || 1})
            </h3>
            <div className="divide-y divide-slate-200">
              {(locations.length > 0
                ? locations
                : [{ id: "primary", name: "Primary Location" }]
              ).map((loc, idx) => (
                <div key={loc.id || idx} className="py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2 w-2 rounded-full bg-violet-600"></span>
                    <div>
                      <p className="text-sm font-medium text-charcoal-navy">{loc.name}</p>
                      <p className="text-xs text-slate-500">
                        {loc.address1
                          ? `${loc.address1}, ${loc.city || ""}`
                          : "All inventory variants tracked"}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-ink">
                    Active
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Cycle Count Instructions & Count Sheet */}
          <div className="rounded-xl border border-slate-200 bg-[rgba(24,24,27,0.06)] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-charcoal-navy">
                Physical inventory count sheet
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Download a pre-formatted worksheet with all product variants and current levels to
                perform an in-person stock check.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadSheet}
              disabled={downloading || totalItems === 0}
              className="shrink-0 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-charcoal-navy shadow-2xs hover:bg-slate-100 disabled:opacity-50 transition cursor-pointer"
            >
              <Download className="h-4 w-4 text-slate-600" strokeWidth={2} />
              {downloading ? "Preparing..." : "Download count sheet"}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-medium text-charcoal-navy hover:bg-slate-100 transition cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onStartCount?.();
              onClose();
            }}
            className="rounded-lg bg-orange-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-orange-600/90 transition shadow-xs cursor-pointer"
          >
            Start count session
          </button>
        </div>
      </div>
    </div>
  );
}
