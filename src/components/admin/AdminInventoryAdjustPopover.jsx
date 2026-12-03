import { useRef, useState } from "react";
import { PlusSquare, Check } from "lucide-react";
import Icon from "@/components/Icons";
import { ADJUST_REASONS, useClickOutside } from "./AdminInventoryHelpers";

// Adjust popup for Available and On hand: change by an amount or set a new total, with a reason
// and an optional note. target: "available" | "onhand"
export function AdjustPopover({ item, target, currentValue, onSave, onHistory, onClose }) {
  const [actionType, setActionType] = useState("set"); // "set" | "add"
  const [inputVal, setInputVal] = useState(currentValue);
  const [reason, setReason] = useState("Correction");
  const [note, setNote] = useState("");
  const [showReasonDropdown, setShowReasonDropdown] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const popoverRef = useRef(null);

  useClickOutside(popoverRef, onClose);

  const handleConfirm = async () => {
    const val = parseInt(inputVal, 10);
    if (isNaN(val) || busy) return;

    let payload;
    if (actionType === "add") {
      if (val === 0) return onClose();
      payload = { delta: val };
    } else {
      // On hand = Available + Committed + Unavailable, so setting On hand sets Available
      const available =
        target === "onhand" ? val - (item.committed || 0) - (item.unavailable || 0) : val;
      if (available < 0) {
        setError("That is less than what is already committed or unavailable.");
        return;
      }
      payload = { available };
    }

    setBusy(true);
    setError("");
    const message = await onSave({ ...payload, reason: ADJUST_REASONS[reason], note: note.trim() });
    setBusy(false);
    if (message) setError(message);
    else onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") handleConfirm();
    if (e.key === "Escape") onClose();
  };

  const step = (delta) => {
    setInputVal((prev) => (parseInt(prev, 10) || 0) + delta);
  };

  return (
    <div
      ref={popoverRef}
      className="absolute right-0 top-full mt-1.5 z-50 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-[0_6px_22px_rgba(24,24,27,0.16)] whitespace-nowrap text-left"
      onClick={(e) => e.stopPropagation()}
    >
      {/* 1. Action + Quantity Compound Control */}
      <div className="flex h-9 items-center rounded-lg border border-slate-400 bg-white overflow-hidden shadow-2xs focus-within:border-orange-600 focus-within:ring-1 focus-within:ring-orange-600">
        {/* Action dropdown: Set to / Add */}
        <div className="relative border-r border-slate-200 bg-white">
          <select
            value={actionType}
            onChange={(e) => {
              const next = e.target.value;
              setActionType(next);
              setInputVal(next === "add" ? 0 : currentValue);
            }}
            className="h-9 appearance-none bg-transparent pl-2.5 pr-6 text-xs sm:text-sm font-normal text-charcoal-navy outline-none cursor-pointer"
          >
            <option value="set">Set to</option>
            <option value="add">Add</option>
          </select>
          <Icon
            name="chevron-down"
            className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-600"
          />
        </div>

        {/* Quantity Input */}
        <input
          type="number"
          autoFocus
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={handleKeyDown}
          className="h-9 w-14 sm:w-16 px-1.5 text-center text-sm font-medium text-charcoal-navy outline-none bg-white"
        />

        {/* Micro Steppers (▲ / ▼) */}
        <div className="flex h-full flex-col border-l border-slate-200">
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Increase quantity"
            className="flex h-4.5 w-4.5 items-center justify-center text-slate-600 hover:bg-slate-100 border-b border-slate-200"
          >
            <Icon name="arrow-up" className="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Decrease quantity"
            className="flex h-4.5 w-4.5 items-center justify-center text-slate-600 hover:bg-slate-100"
          >
            <Icon name="arrow-down" className="h-2.5 w-2.5" />
          </button>
        </div>
      </div>

      {/* 2. Location (the stock record being changed) */}
      <div className="relative">
        <select
          value={item.locationName}
          disabled
          onChange={() => {}}
          className="h-9 appearance-none rounded-lg border border-slate-400 bg-white pl-3 pr-7 text-xs sm:text-sm font-normal text-charcoal-navy outline-none shadow-2xs min-w-32.5"
        >
          <option value={item.locationName}>{item.locationName}</option>
        </select>
      </div>

      {/* 3. Reason for Adjustment Icon Button & Dropdown */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowReasonDropdown((prev) => !prev)}
          title={`Adjustment reason: ${reason}`}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-charcoal-navy transition shadow-2xs ${
            showReasonDropdown ? "ring-1 ring-orange-600 border-orange-600" : ""
          }`}
        >
          <PlusSquare className="h-4 w-4" strokeWidth={1.8} />
        </button>

        {showReasonDropdown && (
          <div className="absolute right-0 top-full mt-1.5 z-50 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-lg text-xs text-charcoal-navy">
            <div className="px-3 py-1 font-semibold text-[11px] text-slate-600 border-b border-slate-100">
              Reason for adjustment
            </div>
            {Object.keys(ADJUST_REASONS).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setReason(r);
                  setShowReasonDropdown(false);
                }}
                className={`w-full text-left px-3 py-1.5 hover:bg-slate-100 transition ${
                  reason === r ? "font-semibold text-violet-600 bg-[rgba(24,24,27,0.06)]" : ""
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 4. Optional note */}
      <input
        type="text"
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Note (optional)"
        aria-label="Note"
        className="h-9 w-36 rounded-lg border border-slate-400 bg-white px-2.5 text-xs sm:text-sm text-charcoal-navy outline-none shadow-2xs focus:border-orange-600 focus:ring-1 focus:ring-orange-600"
      />

      {/* 5. Confirm / Save Button */}
      <button
        type="button"
        onClick={handleConfirm}
        disabled={busy}
        title="Confirm quantity change"
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-charcoal-navy hover:bg-orange-600/90 hover:text-white transition shadow-2xs disabled:opacity-50"
      >
        <Check className="h-4 w-4" strokeWidth={2.5} />
      </button>

      {/* 6. History */}
      {item.itemId && (
        <button
          type="button"
          onClick={onHistory}
          className="text-xs font-medium text-violet-600 hover:underline"
        >
          View history
        </button>
      )}

      {error && (
        <p className="absolute left-2 top-full mt-1 rounded bg-white px-1 text-xs text-orange-700">
          {error}
        </p>
      )}
    </div>
  );
}
