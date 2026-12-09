import { useRef, useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import {
  smallButton,
  iconButton,
  DropLine,
  DragHandle,
  defaultsOf,
} from "@/pages/AdminCustomizeShared";
import { EyeIcon } from "./AdminCustomizeFieldsFieldWidgets";
import { Field } from "./AdminCustomizeFieldsGroupedFields";
import { useInstalledApps } from "@/lib/featureFlags";

// "card_wishlist" only works once the Wishlist app is installed (see pages/AdminApps.jsx): offered
// in "Add block" only then. A card that already has it keeps it until the owner removes it.
const APP_CHILD_TYPES = { card_wishlist: "wishlist" };

export function CardChildren({
  blockSpec,
  items,
  selected,
  insertAfter = null,
  onInsertDone,
  onChange,
  onOpen,
}) {
  const parts = blockSpec.child_blocks;
  const isInstalled = useInstalledApps();
  const addableParts = Object.entries(parts).filter(
    ([type]) => !APP_CHILD_TYPES[type] || isInstalled(APP_CHILD_TYPES[type])
  );

  const [menu, setMenu] = useState(false);

  // The "+" under a part in the preview: open the menu, and the new part goes right after that part
  // (adjusted during render, keyed on the previous value, instead of in an effect)
  const [prevInsertAfter, setPrevInsertAfter] = useState(insertAfter);
  if (prevInsertAfter !== insertAfter) {
    setPrevInsertAfter(insertAfter);
    if (insertAfter !== null) setMenu(true);
  }
  const [drag, setDrag] = useState(null); // { from, over } while a part is being dragged
  const listRef = useRef(null);

  const used = new Set(items.map((c) => c.type));
  const full = items.length >= 12;

  function move(from, to) {
    if (to < 0 || to >= items.length || to === from) return;
    onChange((list) => {
      const [item] = list.splice(from, 1);
      list.splice(to, 0, item);
    });
  }

  function startDrag(e, from) {
    e.preventDefault();
    let over = from;
    setDrag({ from, over });

    const onMove = (ev) => {
      const rows = listRef.current ? [...listRef.current.querySelectorAll("[data-card-part]")] : [];
      for (const row of rows) {
        const box = row.getBoundingClientRect();
        if (ev.clientY >= box.top && ev.clientY <= box.bottom) {
          over = Number(row.dataset.cardPart);
          setDrag({ from, over });
          break;
        }
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDrag(null);
      move(from, over);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  return (
    <div className="border-t border-slate-100 py-4">
      <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          Card parts <span className="font-normal text-slate-400">({items.length}/12)</span>
        </h3>
        <button
          type="button"
          className={smallButton}
          disabled={full}
          onClick={() => setMenu((v) => !v)}
          aria-expanded={menu}
        >
          + Add block
        </button>
      </div>

      {menu && insertAfter !== null && items[insertAfter] && (
        <p className="mb-1.5 text-[11px] text-slate-500">
          Adding after {parts[items[insertAfter].type]?.name}
        </p>
      )}

      {menu && (
        <div
          className="mb-3 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-2"
          role="menu"
        >
          {addableParts.map(([type, partSpec]) => (
            <button
              key={type}
              type="button"
              role="menuitem"
              disabled={used.has(type)}
              title={used.has(type) ? "The card already has this part" : undefined}
              onClick={() => {
                const at =
                  insertAfter !== null ? Math.min(insertAfter + 1, items.length) : items.length;
                onChange((list) =>
                  list.splice(at, 0, {
                    type,
                    hidden: false,
                    settings: defaultsOf(partSpec.settings),
                  })
                );
                setMenu(false);
                onInsertDone?.();
                onOpen(at);
              }}
              className="truncate rounded-md border border-slate-200 bg-white px-2 py-1.5 text-left text-xs text-charcoal-navy hover:border-orange-600 disabled:opacity-40 disabled:hover:border-slate-200"
            >
              {partSpec.name}
            </button>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-600">
          The card is empty. Use "+ Add block" to add an image, title, price and more.
        </p>
      ) : (
        <ul ref={listRef} className="grid gap-1.5">
          {items.map((child, i) => {
            const partSpec = parts[child.type];
            if (!partSpec) return null;

            const dragging = drag?.from === i;
            const lineHere = drag && drag.over === i && drag.from !== i;

            return (
              <li
                key={`${child.type}-${i}`}
                data-card-part={i}
                className={`relative min-w-0 rounded-lg border bg-white ${
                  selected === i ? "border-orange-600" : "border-slate-200"
                } ${dragging ? "opacity-40" : ""}`}
              >
                {lineHere && <DropLine after={drag.over > drag.from} />}

                <div className="flex min-w-0 items-center gap-1 px-1.5 py-1.5 text-sm">
                  <DragHandle
                    label={`Move ${partSpec.name}`}
                    onPointerDown={(e) => startDrag(e, i)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp") {
                        e.preventDefault();
                        move(i, i - 1);
                      }
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        move(i, i + 1);
                      }
                    }}
                  />

                  <button
                    type="button"
                    className={`min-w-0 flex-1 truncate text-left ${child.hidden ? "text-slate-400" : ""}`}
                    onClick={() => onOpen(i)}
                    title={partSpec.name}
                  >
                    {partSpec.name}
                    {child.hidden ? " · Hidden" : ""}
                  </button>

                  <button
                    type="button"
                    className={iconButton}
                    onClick={() =>
                      onChange((list) => {
                        list[i].hidden = !list[i].hidden;
                      })
                    }
                    aria-label={child.hidden ? `Show ${partSpec.name}` : `Hide ${partSpec.name}`}
                    aria-pressed={!child.hidden}
                    title={child.hidden ? "Hidden: click to show" : "Visible: click to hide"}
                  >
                    <EyeIcon hidden={child.hidden} />
                  </button>

                  <button
                    type="button"
                    className={`${iconButton} hover:bg-red-50 hover:text-red-600`}
                    onClick={() => onChange((list) => list.splice(i, 1))}
                    aria-label={`Delete ${partSpec.name}`}
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {items.length > 0 && (
        <p className="mt-2 break-words text-[11px] text-slate-400">
          Click a part to edit it on every card. Drag by the handle to reorder. The badge sits on
          the image; the cart icon and heart sit over it, so their place on the card stays.
        </p>
      )}
    </div>
  );
}

// The style controls under "Card parts". Every value is a setting of the section, so all its cards change together.
// A group lists setting keys; one the section does not have is left out.
const STYLE_GROUPS = [
  {
    id: "grid",
    label: "Grid",
    keys: [
      "columns",
      "product_columns",
      "cs_columns_tablet",
      "columns_mobile",
      "product_columns_mobile",
      "gap",
      "cs_align",
      "cs_max_width",
    ],
  },
  {
    id: "card",
    label: "Card",
    keys: [
      "card_background",
      "cs_border_width",
      "cs_border_color",
      "cs_radius",
      "cs_padding",
      "cs_shadow",
      "card_hover",
      "cs_card_width",
      "cs_image_ratio",
      "cs_image_fit",
    ],
  },
  {
    id: "type",
    label: "Typography",
    keys: ["title", "price", "compare"].flatMap((part) =>
      ["color", "size", "weight", "align"].map((option) => `cs_${part}_${option}`)
    ),
  },
  {
    id: "button",
    label: "Button",
    keys: [
      "cs_button_style",
      "cs_button_color",
      "cs_button_text_color",
      "cs_button_radius",
      "cs_button_full",
    ],
  },
  {
    id: "badge",
    label: "Badge and wishlist heart",
    keys: [
      "cs_badge_position",
      "cs_badge_color",
      "cs_badge_size",
      "cs_heart_position",
      "cs_heart_color",
      "cs_heart_size",
    ],
  },
];

// "promotions" names its column settings differently: copied styles use the common name
const STYLE_ALIASES = { product_columns: "columns", product_columns_mobile: "columns_mobile" };

// The style values of a section, for "Copy styles": { name: value }
export function pickCardStyles(fields, values) {
  const picked = {};
  for (const key of STYLE_GROUPS.flatMap((group) => group.keys)) {
    if (!fields[key]) continue;
    picked[STYLE_ALIASES[key] || key] = values[key] ?? fields[key].default;
  }
  return picked;
}

// Copied styles onto another section's settings; what it does not have, or does not allow, is skipped
export function applyCardStyles(fields, settings, copied) {
  for (const key of STYLE_GROUPS.flatMap((group) => group.keys)) {
    const spec = fields[key];
    const value = copied[STYLE_ALIASES[key] || key];
    if (!spec || value === undefined) continue;
    if (spec.type === "range" && (value < spec.min || value > spec.max)) continue;
    settings[key] = value;
  }
}

// Slider with a number box. An "auto" option left at its default follows the theme: the box is empty.
function StyleRange({ spec, value, onChange }) {
  const auto = spec.auto && value === spec.default;
  const clamp = (n) => Math.min(spec.max, Math.max(spec.min, Math.round(n)));

  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {spec.label}
        {spec.unit ? <span className="font-normal text-slate-400"> ({spec.unit})</span> : null}
      </span>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={spec.min}
          max={spec.max}
          step={spec.step || 1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={spec.label}
          className="min-w-0 flex-1 accent-orange-600"
        />
        <input
          type="number"
          min={spec.min}
          max={spec.max}
          value={auto ? "" : value}
          placeholder="Auto"
          onChange={(e) => {
            if (e.target.value === "") {
              if (spec.auto) onChange(spec.default);
            } else onChange(clamp(Number(e.target.value)));
          }}
          aria-label={`${spec.label} value`}
          className="h-8 w-16 shrink-0 rounded-md border border-slate-200 bg-white px-2 text-xs tabular-nums outline-none focus:border-orange-600"
        />
      </div>
    </div>
  );
}

export function CardStyles({ fields, values, onChange, onReset }) {
  const [open, setOpen] = useState(null); // one group at a time

  return (
    <div className="-mx-4 border-t border-slate-200">
      {STYLE_GROUPS.map((group) => {
        const keys = group.keys.filter((key) => fields[key]);
        if (!keys.length) return null;
        const isOpen = open === group.id;

        return (
          <section key={group.id} className="border-b border-slate-100">
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : group.id)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between px-4 py-2 text-left text-xs font-semibold text-charcoal-navy hover:bg-slate-100"
            >
              {group.label}
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </button>

            {isOpen && (
              <div className="grid gap-4 px-4 pb-4 pt-2">
                {keys.map((key) => {
                  const spec = fields[key];
                  const Control = spec.type === "range" ? StyleRange : Field;
                  return (
                    <Control
                      key={key}
                      spec={spec}
                      value={values[key] ?? spec.default}
                      onChange={(value) => onChange(key, value)}
                    />
                  );
                })}
                <button
                  type="button"
                  onClick={() => onReset(keys)}
                  className="justify-self-start text-xs text-slate-500 underline hover:text-orange-600"
                >
                  Reset {group.label.toLowerCase()}
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
