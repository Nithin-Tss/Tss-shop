import { useEffect, useState } from "react";
import { GripVertical, MoreVertical } from "lucide-react";

export const inputClass =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-orange-600";

export const smallButton =
  "shrink-0 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-violet-600 hover:border-orange-600 disabled:opacity-30";

export const iconButton =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-ink";

// Customizer top bar: the ink editor bar. Ghost controls in white, grouped controls in a hairline well,
// one solid action-brass Save. Light brass marks keyboard focus on the dark ground.
const tbBase =
  "inline-flex h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[13px] font-semibold tracking-[0.01em] transition focus-visible:outline-brand-gold-400 disabled:cursor-not-allowed";
export const tbButton = `${tbBase} px-3 text-white/80 hover:bg-white/[0.08] hover:text-white [&_svg]:text-white/55 hover:[&_svg]:text-white`;
export const tbPrimary =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-orange-600 px-6 text-sm font-semibold text-white transition hover:bg-orange-700 focus-visible:outline-brand-gold-400 disabled:cursor-not-allowed disabled:opacity-40";
// The page switcher: the one light control in the bar, centred, so "which page am I editing" reads first
export const tbPageSelect =
  "tb-select tb-select--light h-10 w-full max-w-72 cursor-pointer appearance-none truncate rounded-lg border-0 bg-white pl-9 pr-9 text-sm font-semibold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_1px_2px_rgba(17,24,39,0.3)] transition hover:bg-slate-50 focus-visible:outline-brand-gold-400";
// A hairline well that groups related bar controls (undo/redo, code links)
export const tbGroup =
  "flex shrink-0 items-center gap-px rounded-lg bg-white/[0.05] p-0.5 ring-1 ring-inset ring-white/10";
// A text control inside a tbGroup well
export const tbGroupItem =
  "inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-md px-2.5 text-[13px] font-semibold text-white/80 transition hover:bg-white/[0.1] hover:text-white focus-visible:outline-brand-gold-400 [&_svg]:text-white/55 hover:[&_svg]:text-white";
export const tbSegment =
  "flex h-8 w-8 items-center justify-center rounded-md text-white/80 transition hover:bg-white/[0.1] hover:text-white focus-visible:outline-brand-gold-400 disabled:cursor-not-allowed disabled:text-white/25 disabled:hover:bg-transparent";
// Selects in the top bar (page picker, sample post/page); the chevron comes from .tb-select in index.css
export const tbSelect =
  "tb-select h-9 max-w-56 cursor-pointer appearance-none whitespace-nowrap rounded-lg border-0 bg-white/[0.08] pl-3 pr-8 text-[13px] font-semibold text-white ring-1 ring-inset ring-white/10 transition hover:bg-white/[0.12] hover:ring-white/20 focus-visible:outline-brand-gold-400 [&_optgroup]:text-ink [&_option]:text-ink";

export const iconProps = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  viewBox: "0 0 24 24",
  "aria-hidden": true,
};

// Images for banners and slides: JPG, PNG or WEBP up to 2MB (checked again by the server)
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_SIZE = 2 * 1024 * 1024;

export function defaultsOf(fields) {
  return Object.fromEntries(
    Object.entries(fields).map(([key, spec]) => [key, structuredClone(spec.default)])
  );
}

// The "Cart icon" and "Wishlist heart" blocks of a section with product cards: the Product card block holds them itself
export const CARD_EXTRA_BLOCKS = ["cart_icon", "wishlist_heart"];

// A ref to a block from the preview: 2 (the block) or "2.1" (its part 1) -> { block, child }
export function parseBlockRef(value) {
  if (Number.isInteger(value)) return { block: value, child: null };
  if (typeof value === "string" && /^\d+\.\d+$/.test(value)) {
    const [block, child] = value.split(".").map(Number);
    return { block, child };
  }
  return { block: null, child: null };
}

// The thin line that shows where a dragged item will land
export function DropLine({ after }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-1 right-1 z-10 h-0.75 rounded-full bg-charcoal-navy shadow-[0_0_0_3px_rgba(24,24,27,0.12)]"
      style={{ top: after ? "calc(100% - 1px)" : "-2px" }}
    />
  );
}

export function DragHandle({ label, onPointerDown, onKeyDown }) {
  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      className="flex h-6 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-slate-400 hover:text-orange-600 active:cursor-grabbing"
      aria-label={label}
      title="Drag to reorder (or use the arrow keys)"
    >
      <GripVertical className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Copy styles / Paste styles
// Only an option that is a style (colours, sizes, spacing, borders, radius, fonts) is copied: never text, images,
// links, products, collections or menus, and never the "Advanced" options (anchor, CSS class, visibility).
// ---------------------------------------------------------------------------------------------------------
const STYLE_TYPES = [
  "color",
  "color_optional",
  "range",
  "number",
  "select",
  "font",
  "font_size",
  "checkbox",
];
const STYLE_GROUPS = ["style", "text", "padding", "button", "layout"];
// "Layout" mixes sizes and structure: only its sizes, spacing, alignment and shape count as style
const LAYOUT_STYLE_KEY =
  /align|width|ratio|fit|size|gap|spacing|padding|radius|height|columns|position/i;

export function isStyleField(key, spec) {
  if (!spec || !STYLE_TYPES.includes(spec.type)) return false;
  const group = spec.group || "content";
  if (!STYLE_GROUPS.includes(group)) return false;
  if (spec.type === "checkbox" && /^(show|hide)_/.test(key)) return false;
  if (group === "layout")
    return spec.type === "range" || spec.type === "number" || LAYOUT_STYLE_KEY.test(key);
  return true;
}

// The style values of one section / block / card part: { key: value }
export function pickStyles(fields, values) {
  const picked = {};
  for (const [key, spec] of Object.entries(fields || {})) {
    if (isStyleField(key, spec) && key in (values || {}))
      picked[key] = structuredClone(values[key]);
  }
  return picked;
}

// "..." button with "Copy styles" and "Paste styles"
export function StyleMenu({ name, count = 1, onCopy, onPaste, className = "" }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (!e.target.closest("[data-style-menu]")) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div data-style-menu className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={iconButton}
        aria-label={`Copy or paste styles: ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Copy / paste styles"
      >
        <MoreVertical className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-1 w-40 rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onCopy();
            }}
            className="block w-full px-3 py-1.5 text-left hover:bg-slate-100"
          >
            Copy styles
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onPaste();
            }}
            className="block w-full px-3 py-1.5 text-left hover:bg-slate-100"
          >
            {count > 1 ? `Paste styles (${count})` : "Paste styles"}
          </button>
        </div>
      )}
    </div>
  );
}
