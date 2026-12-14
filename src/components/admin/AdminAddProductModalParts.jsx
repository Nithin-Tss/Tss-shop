import { useEffect, useRef } from "react";
import { draftId } from "./AdminAddProductVariantUtils";

export function TriCheckbox({ checked, indeterminate, onChange, label }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = Boolean(indeterminate) && !checked;
  });
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={label}
      className="h-4 w-4 cursor-pointer accent-orange-600"
    />
  );
}

export function Modal({ title, onClose, children, footer, wide }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[90vh] w-full flex-col rounded-2xl bg-white shadow-xl ${wide ? "max-w-5xl" : "max-w-lg"}`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-[16px] font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md px-2 text-lg text-slate-500 hover:bg-slate-100"
          >
            ×
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export const ghostButton =
  "h-9 rounded-full px-4 text-[14px] leading-5 font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50";
export const outlineButton =
  "h-8 rounded-full border border-slate-300 bg-white px-3.5 text-[12.5px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
export const primaryButton =
  "h-9 rounded-full bg-orange-600 px-5 text-[14px] leading-5 font-semibold text-white hover:opacity-90 disabled:opacity-50";
export const cellInput =
  "h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-[14px] leading-5 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10";
export const notYet = "Not available yet";

// Edit option names and values; preview the variants created and removed, then save them in one product PATCH
export const blankOption = () => ({
  id: draftId(),
  name: "",
  original: null,
  values: [{ id: draftId(), value: "", original: null }],
  defaultValue: "",
});
