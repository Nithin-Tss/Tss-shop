import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import {
  smallButton,
  iconButton,
  DropLine,
  DragHandle,
  defaultsOf,
} from "@/pages/AdminCustomizeShared";
import { EyeIcon } from "./AdminCustomizeFieldsFieldWidgets";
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
      <div className="mb-3 flex items-center justify-between">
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
                className={`relative rounded-lg border bg-white ${
                  selected === i ? "border-orange-600" : "border-slate-200"
                } ${dragging ? "opacity-40" : ""}`}
              >
                {lineHere && <DropLine after={drag.over > drag.from} />}

                <div className="flex items-center gap-1 px-1.5 py-1.5 text-sm">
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
        <p className="mt-2 text-[11px] text-slate-400">
          Click a part to edit it on every card. Drag by the handle to reorder. The badge sits on
          the image; the cart icon and heart sit over it, so their place on the card stays.
        </p>
      )}
    </div>
  );
}
