import { useEffect, useId, useRef, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import {
  smallButton,
  iconButton,
  DropLine,
  DragHandle,
  CARD_EXTRA_BLOCKS,
  StyleMenu,
  defaultsOf,
} from "@/pages/AdminCustomizeShared";
import { EyeIcon } from "./AdminCustomizeFieldsFieldWidgets";
import { useInstalledApps } from "@/lib/featureFlags";

// Block types that only work once their app is installed (see pages/AdminApps.jsx): offered in the
// "Add block" picker only then. A block already added/saved stays - only adding a new one is blocked.
const APP_BLOCK_TYPES = { wishlist: "wishlist", wishlist_heart: "wishlist" };

export function blockTitle(block, blockSpec, i) {
  const s = block.settings || {};
  const strip = (html) =>
    (html || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const text =
    s.heading ||
    s.title ||
    s.text ||
    s.label ||
    strip(s.body) ||
    (s.items ? s.items.split("\n").find((line) => line.trim()) : "") ||
    s.address ||
    s.alt ||
    (s.products?.length
      ? `${s.products.length} product${s.products.length === 1 ? "" : "s"}`
      : "") ||
    (s.collections?.length
      ? `${s.collections.length} collection${s.collections.length === 1 ? "" : "s"}`
      : "") ||
    (block.type === "spacer" ? `${s.height}px` : "") ||
    s.url ||
    "";
  return text ? `${blockSpec.name}: ${text}` : `${blockSpec.name} ${i + 1}`;
}

// A search box over a short list (Add section, Add block). Typing filters, Arrow keys move,
// Enter picks, Escape closes. items: [{ key, name, disabled?, title? }]. It takes focus when it opens (autoFocus).
export function SearchPicker({
  label,
  items,
  onPick,
  onClose,
  autoFocus = true,
  emptyText = "Nothing matches.",
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listId = useId();

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const q = query.trim().toLowerCase();
  const shown = q
    ? items.filter((i) => i.name.toLowerCase().includes(q) || i.key.toLowerCase().includes(q))
    : items;
  const current = Math.min(active, Math.max(shown.length - 1, 0));
  const optionId = (i) => `${listId}-${i}`;

  useEffect(() => {
    document.getElementById(`${listId}-${current}`)?.scrollIntoView?.({ block: "nearest" });
  }, [current, listId, q]);

  // The next enabled row in a direction (wrapping), so disabled rows are skipped
  function step(delta) {
    if (!shown.length) return;
    for (let n = 1; n <= shown.length; n++) {
      const i = (current + delta * n + shown.length * n) % shown.length;
      if (!shown[i].disabled) {
        setActive(i);
        return;
      }
    }
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      step(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = shown[current];
      if (item && !item.disabled) onPick(item.key);
    } else if (e.key === "Escape") {
      // Closes only the picker: the customizer's own Escape (back one level) is skipped
      e.preventDefault();
      onClose?.();
    }
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown.length ? optionId(current) : undefined}
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        className="mb-1.5 h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm outline-none focus:border-orange-600"
      />

      <div
        id={listId}
        role="listbox"
        aria-label={label}
        className="grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto"
      >
        {shown.map((item, i) => (
          <div
            key={item.key}
            id={optionId(i)}
            role="option"
            aria-selected={i === current}
            aria-disabled={item.disabled || undefined}
            title={item.title}
            // The click must not take focus from the search box
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => !item.disabled && setActive(i)}
            onClick={() => !item.disabled && onPick(item.key)}
            className={`cursor-pointer truncate rounded-md border bg-white px-2 py-1.5 text-left text-xs text-charcoal-navy ${
              i === current && !item.disabled
                ? "border-orange-600 ring-1 ring-orange-600"
                : "border-slate-200"
            } ${item.disabled ? "cursor-not-allowed opacity-40" : ""}`}
          >
            {item.name}
          </div>
        ))}
      </div>

      <p role="status" className={shown.length ? "sr-only" : "px-1 pt-1 text-xs text-slate-600"}>
        {shown.length ? `${shown.length} result${shown.length === 1 ? "" : "s"}` : emptyText}
      </p>
    </div>
  );
}

// The blocks of a section: add any type, open one to edit it, drag to reorder or onto another section
export function SectionBlocks({
  sectionId,
  spec,
  blocks,
  drag,
  dropTarget,
  startDrag,
  onChange,
  onOpen,
  onDuplicate,
  onToggle,
  onRemove,
  multi = [],
  onMultiSelect,
  onCopyStyles,
  onPasteStyles,
}) {
  // A section's Product card is built in (it can't be added twice, hidden or deleted) and holds the cart icon and
  // heart itself: none of those three is offered
  const hasCard = blocks.some((b) => b.type === "card_layout");
  const isInstalled = useInstalledApps();

  const types = Object.entries(spec.blocks).filter(
    ([type, blockSpec]) =>
      !blockSpec.child_blocks &&
      !(hasCard && CARD_EXTRA_BLOCKS.includes(type)) &&
      (!APP_BLOCK_TYPES[type] || isInstalled(APP_BLOCK_TYPES[type]))
  );

  const [menu, setMenu] = useState(false);

  const [at, setAt] = useState(null);

  const full = blocks.length >= spec.max_blocks;

  // Some types have their own limit (e.g. at most 8 slides)
  const atLimit = (type) =>
    spec.type_limits?.[type] !== undefined &&
    blocks.filter((b) => b.type === type).length >= spec.type_limits[type];

  function add(type) {
    const blockSpec = spec.blocks[type];
    const index = at !== null && at < blocks.length ? at + 1 : blocks.length;
    onChange((list) =>
      list.splice(index, 0, { type, hidden: false, settings: defaultsOf(blockSpec.settings) })
    );
    setMenu(false);
    setAt(null);
    onOpen(index);
  }

  function move(i, delta) {
    const j = i + delta;
    if (j < 0 || j >= blocks.length) return;
    onChange((list) => {
      [list[i], list[j]] = [list[j], list[i]];
    });
  }

  return (
    <div className="border-t border-slate-100 pt-4">
      <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          Blocks{" "}
          <span className="font-normal text-slate-400">
            ({blocks.length}/{spec.max_blocks})
          </span>
        </h3>

        <button
          type="button"
          className={smallButton}
          disabled={full}
          onClick={() => {
            setAt(null);
            setMenu((v) => !v);
          }}
          aria-expanded={menu}
        >
          + Add block
        </button>
      </div>

      {menu && (
        <div className="mb-3 rounded-lg border border-slate-200 bg-slate-100 p-2">
          {at !== null && blocks[at] && (
            <p className="mb-1.5 text-[11px] text-slate-500">
              Adding after {spec.blocks[blocks[at].type]?.name}
            </p>
          )}
          {full && (
            <p className="mb-1.5 text-[11px] text-slate-600">
              This section has the most blocks it can hold ({spec.max_blocks}).
            </p>
          )}
          <SearchPicker
            label="Search blocks"
            emptyText="No block matches."
            items={types.map(([type, blockSpec]) => ({
              key: type,
              name: blockSpec.name,
              disabled: full || atLimit(type),
              title: atLimit(type)
                ? `Up to ${spec.type_limits[type]} ${blockSpec.name.toLowerCase()}s`
                : undefined,
            }))}
            onPick={add}
            onClose={() => setMenu(false)}
          />
        </div>
      )}

      {hasCard && (
        <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Every card of this section is drawn from the Product card block below: open it to change
          the image, title, price and the other parts of every card. The card options above (vendor,
          rating, price, image shape and so on) are used only if you edited this section's code in
          Edit code.
        </p>
      )}

      {blocks.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-600">
          No blocks yet. Use "+ Add block" to add text, images, buttons, lists and more.
        </p>
      ) : (
        <ul className="grid gap-1.5">
          {blocks.map((block, i) => {
            const blockSpec = spec.blocks[block.type];

            const lineHere =
              dropTarget?.kind === "block" &&
              dropTarget.sectionId === sectionId &&
              dropTarget.index === i;

            const dragging =
              drag?.kind === "block" && drag.sectionId === sectionId && drag.index === i;

            if (!blockSpec) return null;

            const title = blockTitle(block, blockSpec, i);

            return (
              <li
                key={i}
                data-drop-block={`${sectionId}|${i}`}
                className={`relative min-w-0 rounded-lg border bg-white ${
                  multi.includes(i)
                    ? "border-orange-600 ring-1 ring-orange-600"
                    : "border-slate-200"
                } ${dragging ? "opacity-40" : ""}`}
              >
                {lineHere && <DropLine after={dropTarget.after} />}

                <div className="flex min-w-0 items-center gap-1 px-1.5 py-1.5 text-sm">
                  <DragHandle
                    label={`Move ${blockSpec.name}`}
                    onPointerDown={(e) => startDrag(e, { kind: "block", sectionId, index: i })}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp") {
                        e.preventDefault();
                        move(i, -1);
                      }
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        move(i, 1);
                      }
                    }}
                  />

                  <button
                    type="button"
                    className={`min-w-0 flex-1 truncate text-left ${block.hidden ? "text-slate-400" : ""}`}
                    onClick={(e) => (e.shiftKey && onMultiSelect ? onMultiSelect(i) : onOpen(i))}
                    title={onMultiSelect ? `${title} (Shift + click to select several)` : title}
                  >
                    {title}
                  </button>

                  {onCopyStyles && !blockSpec.child_blocks && (
                    <StyleMenu
                      name={blockSpec.name}
                      count={multi.includes(i) ? multi.length : 1}
                      onCopy={() => onCopyStyles(i)}
                      onPaste={() => onPasteStyles(i)}
                    />
                  )}

                  {!blockSpec.child_blocks && (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggle(i)}
                        className={iconButton}
                        aria-label={
                          block.hidden ? `Show ${blockSpec.name}` : `Hide ${blockSpec.name}`
                        }
                        aria-pressed={!block.hidden}
                        title={block.hidden ? "Hidden: click to show" : "Visible: click to hide"}
                      >
                        <EyeIcon hidden={block.hidden} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDuplicate(i)}
                        disabled={full || atLimit(block.type)}
                        className={`${iconButton} disabled:opacity-30`}
                        aria-label={`Duplicate ${blockSpec.name}`}
                        title="Duplicate"
                      >
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </button>
                    </>
                  )}

                  {!spec.required_blocks?.includes(block.type) && (
                    <button
                      type="button"
                      className={`${iconButton} hover:bg-red-50 hover:text-red-600`}
                      onClick={() => onRemove(i)}
                      aria-label={`Delete ${blockSpec.name}`}
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {blocks.length > 0 && (
        <p className="mt-2 break-words text-[11px] text-slate-400">
          Click a block to edit it. Shift + click selects several blocks, then paste styles onto
          them from the "..." menu. Drag by the handle to reorder, or onto another section that
          appears below.
        </p>
      )}
    </div>
  );
}
