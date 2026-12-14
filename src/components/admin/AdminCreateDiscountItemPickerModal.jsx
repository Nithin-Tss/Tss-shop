import { useMemo, useState } from "react";
import Icon from "@/components/Icons";

// GENERIC ITEM PICKER MODAL (Products, Collections, Customers)
export function ItemPickerModal({
  isOpen,
  mode,
  availableProducts = [],
  availableCollections = [],
  availableCustomers = [],
  loading = false,
  onClose,
  onConfirm,
  initialSelected = [],
}) {
  const [search, setSearch] = useState("");
  const [selectedMap, setSelectedMap] = useState(() => {
    const map = {};
    initialSelected.forEach((item) => {
      map[item.id] = item;
    });
    return map;
  });

  const list = useMemo(() => {
    if (mode === "products") return availableProducts;
    if (mode === "collections") return availableCollections;
    return availableCustomers;
  }, [mode, availableProducts, availableCollections, availableCustomers]);

  const filtered = useMemo(() => {
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter((item) => {
      const name = item.title || item.name || `${item.first_name || ""} ${item.last_name || ""}`;
      return name.toLowerCase().includes(q) || (item.email && item.email.toLowerCase().includes(q));
    });
  }, [list, search]);

  if (!isOpen) return null;

  const toggleItem = (item) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[item.id]) delete next[item.id];
      else next[item.id] = item;
      return next;
    });
  };

  const selectedCount = Object.keys(selectedMap).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px] animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="flex flex-col w-full max-w-155 max-h-[85vh] rounded-2xl bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900 capitalize">Select {mode}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/50">
          <div className="relative">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${mode}...`}
              className="w-full h-10 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-orange-600"
            />
          </div>
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-400">Loading {mode}...</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">No {mode} found.</div>
          ) : (
            filtered.map((item) => {
              const isChecked = Boolean(selectedMap[item.id]);
              const title =
                item.title ||
                item.name ||
                `${item.first_name || ""} ${item.last_name || ""}`.trim() ||
                item.email ||
                "Untitled";
              const subtitle = item.price
                ? `$${item.price}`
                : item.email || (item.product_count ? `${item.product_count} products` : "");

              return (
                <label
                  key={item.id}
                  onClick={() => toggleItem(item)}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-slate-50 cursor-pointer transition"
                >
                  <div className="flex items-center gap-3 truncate pr-4">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {}} // handled by parent onClick
                      className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                    />
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-slate-100 text-sm text-slate-600">
                      <Icon
                        name={
                          mode === "products"
                            ? "package"
                            : mode === "collections"
                              ? "folder"
                              : "user"
                        }
                        className="h-4 w-4"
                      />
                    </div>
                    <div className="truncate">
                      <div className="font-medium text-sm text-slate-900 truncate">{title}</div>
                      {subtitle && <div className="text-xs text-slate-500">{subtitle}</div>}
                    </div>
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <span className="text-xs text-slate-500">
            {selectedCount} {mode} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                // Hand back the freshest copy of each pick (titles may have changed since it was chosen)
                const latest = new Map(list.map((item) => [item.id, item]));
                onConfirm(Object.values(selectedMap).map((item) => latest.get(item.id) || item));
              }}
              className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-black"
            >
              Add {mode}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
