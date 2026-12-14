import { useEffect, useRef, useState } from "react";
import { Plus, PlusCircle, Search, ChevronsUpDown } from "lucide-react";
import { inputClass } from "./AdminAddProductUtils";

/* ---------- small building blocks ---------- */

export function Card({ title, hint, action, children }) {
  return (
    <section>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.05)]">
        {(title || action) && (
          <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              {title && (
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-slate-900">
                  {title}
                </h2>
              )}
              {hint && <p className="mt-0.5 text-[13px] leading-[1.45] text-slate-500">{hint}</p>}
            </div>
            {action && <div className="shrink-0">{action}</div>}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}

export function Field({ label, help, error, children, className = "", as = "label" }) {
  const Component = as;
  return (
    <Component className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-medium tracking-[-0.003em] text-slate-800">
        {label}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-[12.5px] text-red-600">{error}</span>
      ) : (
        help && <span className="mt-1 block text-[12.5px] text-slate-500">{help}</span>
      )}
    </Component>
  );
}

export function FieldError({ message }) {
  return message ? <span className="mt-1 block text-[12.5px] text-red-600">{message}</span> : null;
}

export const withError = (error) => (error ? "border-red-400" : "");

export function currencyGlyph(code) {
  if (!code) return "$";
  try {
    return (
      new Intl.NumberFormat("en", {
        style: "currency",
        currency: code,
        currencyDisplay: "narrowSymbol",
      })
        .formatToParts(0)
        .find((p) => p.type === "currency")?.value || code
    );
  } catch {
    return code;
  }
}

export function MoneyInput({
  value,
  onChange,
  placeholder = "0.00",
  error,
  symbol = "$",
  ...rest
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;

    const handleWheel = (e) => {
      // Prevent browser's native number input stepping on mouse wheel
      e.preventDefault();
      if (document.activeElement === el) {
        el.blur();
      }
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", handleWheel);
    };
  }, []);

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] leading-5 text-slate-400">
        {symbol}
      </span>
      <input
        ref={inputRef}
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onWheel={(e) => e.target.blur()}
        placeholder={placeholder}
        className={`${inputClass} pl-7 ${withError(error)}`}
        {...rest}
      />
    </div>
  );
}

export const sameText = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Round "+" button beside a sidebar label
export function CircleAddButton({ label, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="inline-flex h-6 w-6 items-center justify-center rounded-full border-[1.5px] border-slate-600 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
    >
      <Plus className="h-3.5 w-3.5" strokeWidth={2} />
    </button>
  );
}

// Removable grey chips in a rounded box
export function ChipBox({ values, onRemove, empty }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-slate-300 bg-white p-1.5">
      {values.length ? (
        values.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[14px] leading-5 text-slate-800"
          >
            {v}
            {onRemove && (
              <button
                type="button"
                aria-label={`Remove ${v}`}
                onClick={() => onRemove(v)}
                className="text-slate-500 hover:text-orange-600"
              >
                ×
              </button>
            )}
          </span>
        ))
      ) : (
        <span className="px-1.5 text-[14px] leading-5 text-slate-400">{empty}</span>
      )}
    </div>
  );
}

// Search popover shared by the "+" buttons: filters existing values, offers Add "typed value"
export function AddValuePopover({
  title,
  options,
  selected = [],
  onPick,
  onClose,
  canCreate = true,
  busy,
  error,
}) {
  const [query, setQuery] = useState("");
  const boxRef = useRef(null);
  const typed = query.trim();

  useEffect(() => {
    const outside = (e) => boxRef.current && !boxRef.current.contains(e.target) && onClose();
    const escape = (e) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [onClose]);

  const matches = options.filter(
    (o) => !selected.some((s) => sameText(s, o)) && o.toLowerCase().includes(typed.toLowerCase())
  );
  const exact = [...options, ...selected].find((o) => typed && sameText(o, typed));
  const pick = (value) => !busy && onPick(value);

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label={title}
      className="absolute right-0 top-8 z-40 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
    >
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (exact && !selected.some((s) => sameText(s, exact))) pick(exact);
          else if (!exact && typed && canCreate) pick(typed);
        }}
        placeholder="Search"
        aria-label={`Search ${title.toLowerCase()}`}
        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-[14px] leading-5 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
      />
      <ul className="mt-1 max-h-56 overflow-y-auto text-[14px] leading-5">
        {matches.map((o) => (
          <li key={o}>
            <button
              type="button"
              onClick={() => pick(o)}
              className="w-full rounded-md px-2.5 py-1.5 text-left hover:bg-slate-100"
            >
              {o}
            </button>
          </li>
        ))}
        {typed && !exact && canCreate && (
          <li>
            <button
              type="button"
              onClick={() => pick(typed)}
              disabled={busy}
              className="w-full rounded-md px-2.5 py-1.5 text-left font-medium text-charcoal-navy hover:bg-slate-100 disabled:opacity-50"
            >
              {busy ? "Adding..." : `Add "${typed}"`}
            </button>
          </li>
        )}
        {!matches.length && !(typed && !exact && canCreate) && (
          <li className="px-2.5 py-1.5 text-slate-400">No matches</li>
        )}
      </ul>
      {error && <p className="px-2.5 pb-1 text-[12.5px] text-red-600">{error}</p>}
    </div>
  );
}

export const RECOMMENDED_OPTIONS = [
  "Allergen information",
  "Beer style",
  "Beer variety",
  "Country",
  "Dietary preferences",
  "Dietary supplements",
  "Package type",
  "Volume",
  "Pack size",
];

// "Add another option" dropdown: search the recommended names, or start a custom option
export function OptionPicker({ label, usedNames, onPick }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const buttonRef = useRef(null);
  const boxRef = useRef(null);
  const listRef = useRef(null);
  const typed = query.trim();

  const used = usedNames.map((n) => n.toLowerCase());
  const matches = RECOMMENDED_OPTIONS.filter(
    (n) => !used.includes(n.toLowerCase()) && n.toLowerCase().includes(typed.toLowerCase())
  );
  // Keyboard order: the matches (or Create "typed" when none), then the fixed custom row
  const items = [
    ...matches.map((n) => ({ key: n, label: n, name: n })),
    ...(!matches.length && typed
      ? [{ key: "typed", label: `Create "${typed}"`, name: typed, custom: true }]
      : []),
    { key: "custom", name: typed, custom: true, footer: true },
  ];
  const current = Math.min(active, items.length - 1);

  const close = (refocus) => {
    setOpen(false);
    setQuery("");
    setActive(0);
    if (refocus) buttonRef.current?.focus();
  };
  const pick = (item) => {
    close(true);
    onPick(item.name, item.custom);
  };

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => {
      if (boxRef.current?.contains(e.target) || buttonRef.current?.contains(e.target)) return;
      close(boxRef.current?.contains(document.activeElement));
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${current}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [current, open]);

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((current + step + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(items[current]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  };

  const rowClass = (i) =>
    `flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[14px] leading-5 text-slate-800 hover:bg-slate-100 ${
      i === current ? "bg-slate-100" : ""
    }`;
  const footerIndex = items.length - 1;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? close(false) : setOpen(true))}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-[14px] leading-5 font-semibold text-charcoal-navy hover:underline"
      >
        <PlusCircle className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        {label}
      </button>
      {open && (
        <div
          ref={boxRef}
          role="dialog"
          aria-label="Add an option"
          onKeyDown={onKeyDown}
          className="absolute left-0 top-full z-40 mt-2 flex w-72 max-w-[calc(100vw-2rem)] flex-col rounded-2xl border border-slate-200 bg-white shadow-[0_8px_24px_-6px_rgba(24,24,27,0.18)]"
        >
          <div className="p-3 pb-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                placeholder="Search"
                aria-label="Search options"
                aria-controls="option-picker-list"
                aria-activedescendant={`option-picker-${items[current].key}`}
                className="h-10 w-full rounded-[10px] border border-slate-300 bg-white pl-9 pr-3 text-[14px] leading-5 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>
          <ul
            id="option-picker-list"
            role="listbox"
            ref={listRef}
            className="max-h-64 overflow-y-auto px-2 pb-2"
          >
            {matches.length > 0 && (
              <li
                role="presentation"
                className="px-3 pb-1 pt-1 text-[12.5px] font-medium text-slate-500"
              >
                Recommended
              </li>
            )}
            {items.slice(0, -1).map((item, i) => (
              <li
                key={item.key}
                id={`option-picker-${item.key}`}
                role="option"
                aria-selected={i === current}
                data-index={i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(item)}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer ${rowClass(i)}`}
              >
                {item.label}
              </li>
            ))}
            {items.length === 1 && (
              <li className="px-3 py-2 text-[14px] leading-5 text-slate-400">
                No more suggestions
              </li>
            )}
          </ul>
          <div className="border-t border-slate-200 p-2">
            <button
              type="button"
              id={`option-picker-${items[footerIndex].key}`}
              data-index={footerIndex}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(items[footerIndex])}
              onMouseEnter={() => setActive(footerIndex)}
              className={`${rowClass(footerIndex)} font-medium`}
            >
              <PlusCircle className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
              Create custom option
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Full-width rounded dropdown with up/down chevrons
export function ChevronSelect({ id, value, onChange, label, children }) {
  return (
    <div className="relative">
      <select
        id={id}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full appearance-none rounded-[10px] border border-slate-300 bg-white pl-3.5 pr-9 text-[14px] leading-5 text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10"
      >
        {children}
      </select>
      <ChevronsUpDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600"
        strokeWidth={1.8}
        aria-hidden="true"
      />
    </div>
  );
}

// Trimmed, non-empty values without case-insensitive duplicates, sorted
export const uniqueText = (values) =>
  values
    .map((v) => (v || "").trim())
    .filter((v, i, all) => v && all.findIndex((x) => sameText(x, v)) === i)
    .sort((a, b) => a.localeCompare(b));
