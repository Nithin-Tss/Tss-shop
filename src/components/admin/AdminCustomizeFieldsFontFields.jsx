import { useContext, useEffect, useRef, useState } from "react";
import { ChevronDown, AlignLeft, AlignCenter, AlignRight, AlignJustify } from "lucide-react";
import { inputClass } from "@/pages/AdminCustomizeShared";
import { FontsContext } from "./AdminCustomizeFieldsContexts";

export const ALIGN_ICONS = {
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
  justify: AlignJustify,
};

// One stable change handler per option, so unchanged options don't re-render
export function useOptionHandlers(onChange) {
  const ref = useRef(onChange);
  useEffect(() => {
    ref.current = onChange;
  });
  const handlers = useRef({});
  return (key) => (handlers.current[key] ||= (value) => ref.current(key, value));
}

// Loads every Google font once (regular weight) so the font picker can show each name in its own font
export function useFontPreviews(fonts, active) {
  useEffect(() => {
    if (!active || document.getElementById("tss-font-previews")) return;
    const families = fonts
      .filter((f) => f.google)
      .map((f) => `family=${encodeURIComponent(f.google).replace(/%20/g, "+")}:wght@400`);
    if (!families.length) return;
    const link = document.createElement("link");
    link.id = "tss-font-previews";
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap`;
    document.head.appendChild(link);
  }, [fonts, active]);
}

// What the browser shows if the font can't load
export function FontFallback({ value }) {
  const fonts = useContext(FontsContext);
  const stack = fonts.find((f) => f.key === value)?.stack || "";
  const fallback = stack.split(",").slice(1).join(", ").replace(/"/g, "");
  return fallback ? (
    <span className="mt-1 block text-[11px] leading-snug text-slate-400">Fallback: {fallback}</span>
  ) : null;
}

export function FontPicker({ value, allowTheme, onChange, label }) {
  const fonts = useContext(FontsContext);

  const [open, setOpen] = useState(false);

  const ref = useRef(null);

  useFontPreviews(fonts, open);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const current = fonts.find((f) => f.key === value);

  const options = [
    ...(allowTheme ? [{ key: "", label: "Use theme font", stack: "inherit" }] : []),
    ...fonts,
  ];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => e.key === "Escape" && open && (e.preventDefault(), setOpen(false))}
        className={`${inputClass} flex items-center justify-between text-left`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        style={{ fontFamily: current?.stack }}
      >
        <span className="truncate">{current ? current.label : "Use theme font"}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.8} />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {options.map((font) => (
            <li key={font.key || "theme"}>
              <button
                type="button"
                role="option"
                aria-selected={font.key === value}
                onClick={() => {
                  onChange(font.key);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[15px] hover:bg-slate-100 ${
                  font.key === value ? "bg-violet-100" : ""
                }`}
                style={{ fontFamily: font.stack }}
              >
                {font.label}
                {font.google && (
                  <span className="font-sans text-[10px] uppercase text-slate-400">Google</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Size in px with quick presets; 0 means "use the theme size"
export function FontSizeInput({ spec, value, onChange }) {
  const presets = Object.entries(spec.presets || {});

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => onChange(0)}
          className={`rounded-md border px-2 py-1 text-[11px] ${!value ? "border-charcoal-navy bg-charcoal-navy text-white" : "border-slate-200 text-violet-600 hover:border-charcoal-navy"}`}
        >
          Theme
        </button>
        {presets.map(([name, size]) => (
          <button
            key={name}
            type="button"
            onClick={() => onChange(size)}
            className={`rounded-md border px-2 py-1 text-[11px] ${value === size ? "border-charcoal-navy bg-charcoal-navy text-white" : "border-slate-200 text-violet-600 hover:border-charcoal-navy"}`}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="flex h-10 items-center overflow-hidden rounded-lg border border-slate-200 bg-white focus-within:border-orange-600">
        <input
          type="number"
          min={spec.min}
          max={spec.max}
          value={value || ""}
          placeholder="Theme"
          onChange={(e) => {
            const n = Math.round(Number(e.target.value));
            if (e.target.value === "") onChange(0);
            else if (!Number.isNaN(n)) onChange(n);
          }}
          onBlur={(e) => {
            const n = Math.round(Number(e.target.value));
            if (n) onChange(Math.min(spec.max, Math.max(spec.min, n)));
          }}
          className="h-full min-w-0 flex-1 px-3 text-sm outline-none"
          aria-label={spec.label}
        />
        <span className="border-l border-slate-200 bg-slate-100 px-3 text-xs leading-10 text-slate-600">
          {spec.unit || "px"}
        </span>
      </div>
    </div>
  );
}
