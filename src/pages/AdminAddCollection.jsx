import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ChevronDown,
  ChevronLeft,
  Upload,
  LayoutGrid,
  List,
  Filter,
  X,
  Plus,
  Pencil,
  Search,
  Image as ImageIcon,
  Minus,
} from "lucide-react";
import AdminSidebar, { AdminHeader } from "@/components/AdminSidebar";
import { storeBaseUrl, apiGet, apiPatch, apiPost, apiUpload } from "@/lib/api";
import { getActiveStore, getSession } from "@/lib/auth";
import SharedRichTextEditor from "@/components/RichTextEditor";
import LineIcon from "@/components/Icons";

// Add collection (/admin/online-store/collections/new) and Edit collection (/collections/:collectionId).
// A manual collection holds the products picked for it; an automated one every product matching its
// conditions (the server keeps it up to date when products change).

const LIST_PATH = "/admin/online-store/collections";

// Same fields and comparisons as the server (apps/catalog/services.py RULE_FIELDS / RULE_OPERATORS)
const RULE_FIELDS = [
  { value: "product_category", label: "Product category", kind: "text" },
  { value: "tag", label: "Tag", kind: "text" },
  { value: "vendor", label: "Vendor", kind: "text" },
  { value: "price", label: "Price", kind: "number" },
  { value: "product_type", label: "Product type", kind: "text" },
  { value: "inventory_stock", label: "Inventory stock", kind: "number" },
  { value: "status", label: "Status", kind: "status" },
];
const OPERATORS = {
  equals: "is equal to",
  not_equals: "is not equal to",
  contains: "contains",
  greater_than: "greater than",
  less_than: "less than",
};
const OPERATORS_FOR = {
  text: ["equals", "not_equals", "contains"],
  status: ["equals", "not_equals"],
  number: ["equals", "not_equals", "greater_than", "less_than"],
};
const PRODUCT_STATUSES = ["active", "draft", "archived"];
const TEMPLATES = ["Default collection"];

const fieldKind = (field) => RULE_FIELDS.find((f) => f.value === field)?.kind || "text";

const EMPTY_FORM = {
  name: "",
  description: "",
  image_url: "",
  handle: "",
  type: "manual",
  status: "active",
  match: "all",
  rules: [],
  products: [],
  excluded_products: [],
  include_collections: [],
  theme_template: "Default collection",
  seo_title: "",
  seo_description: "",
  sales_channels: null, // channel ids; null until the store's channels load
};

function slugify(text) {
  return (text || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);
}

const plainText = (html) =>
  (html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function formatPrice(value) {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  return Number.isFinite(n)
    ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "";
}

// ---------------------------------------------------------------- shared styles

const card =
  "rounded-xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(24,24,27,0.04)]";
const cardTitle = "text-[15px] font-semibold text-ink";
const labelClass = "mb-1.5 block text-[13px] font-medium text-slate-600";
const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[14px] text-ink outline-none transition placeholder:text-slate-400 focus:border-orange-600 focus:ring-2 focus:ring-ink/10";
const subtleButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] font-medium text-[rgba(24,24,27,0.88)] transition hover:bg-slate-50 disabled:opacity-40";
const iconButton =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-orange-600";

const ICONS = {
  back: "back",
  upload: "upload",
  grid: "grid",
  list: "list",
  filter: "filter",
  x: "x",
  plus: "plus",
  edit: "edit",
  search: "search",
  image: "image",
  minus: "minus",
};

const ICON_COMPONENTS = {
  back: ChevronLeft,
  upload: Upload,
  grid: LayoutGrid,
  list: List,
  filter: Filter,
  x: X,
  plus: Plus,
  edit: Pencil,
  search: Search,
  image: ImageIcon,
  minus: Minus,
};

function Icon({ d, className = "h-4 w-4" }) {
  const Comp = ICON_COMPONENTS[d];
  if (Comp) {
    return <Comp className={className} strokeWidth={1.8} aria-hidden="true" />;
  }
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

// ---------------------------------------------------------------- rich text

// Professional Shopify-style editor for collections, blog posts, pages and policies.
export const RichTextEditor = SharedRichTextEditor;

// ---------------------------------------------------------------- include products from collections

// "Include products from collections": a searchable multi-select dropdown of the store's other collections. Every
// row has a checkbox; the list stays open while ticking, and "Add (n)" adds all ticked ones at once as rows
// ("Pinot Noir · 6 products") with a × to remove. Collections already added show ticked and disabled, and so do
// ones that would create a loop. `collections` is the store's current list (the collection being edited left out).

export const productsLabel = (count) => `${count ?? 0} product${count === 1 ? "" : "s"}`;

// The collections matching what was typed (added ones included, they show ticked and disabled)
export function matchingCollections(collections, query) {
  const q = (query || "").trim().toLowerCase();
  return collections.filter((c) => !q || c.name.toLowerCase().includes(q));
}

// Why a collection can't be added, or "" when it can. The server still has the last word (its message is shown
// in the alert); this only warns early. `currentId` is the collection being edited. A loop is found when the
// collection already includes the current one, directly or through others (needs `include_collections` on the
// list items; without it nothing is flagged here).
export function blockedReason(collection, selected, byId, currentId) {
  if (selected.includes(collection.id)) return "Already added";
  if (!currentId) return "";
  const seen = new Set();
  const stack = [collection.id];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const next of byId[id]?.include_collections || []) {
      if (next === currentId) return "Includes this collection, so adding it would create a loop";
      stack.push(next);
    }
  }
  return "";
}

export function IncludeCollectionsPicker({ collections, selected, error, onChange, currentId }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [ticked, setTicked] = useState([]); // ids ticked in the dropdown, not added yet
  const box = useRef(null);
  const searchRef = useRef(null);
  const pendingFocusRef = useRef(null);
  const suppressFocusOpenRef = useRef(false);
  const listId = useId();

  const byId = useMemo(() => Object.fromEntries(collections.map((c) => [c.id, c])), [collections]);
  const shown = matchingCollections(collections, query);
  const reasons = useMemo(
    () =>
      Object.fromEntries(
        collections.map((c) => [c.id, blockedReason(c, selected, byId, currentId)])
      ),
    [collections, selected, byId, currentId]
  );
  const selectable = (c) => !reasons[c.id];
  const shownSelectable = shown.filter(selectable);
  // An added id whose collection no longer exists is not shown
  const added = selected.map((id) => byId[id]).filter(Boolean);
  // Ticks that are still valid (the selection may have changed under them)
  const validTicks = ticked.filter((id) => byId[id] && !reasons[id]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggle = (id) =>
    setTicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectAllShown = () =>
    setTicked((prev) => [...new Set([...prev, ...shownSelectable.map((c) => c.id)])]);

  const add = () => {
    if (validTicks.length === 0) return;
    // In the list's order, not the order they were ticked
    const toAdd = collections.map((c) => c.id).filter((id) => validTicks.includes(id));
    onChange([...selected, ...toAdd.filter((id) => !selected.includes(id))]);
    setTicked([]);
    setQuery("");
    setOpen(false);
  };

  // Arrow keys move between the checkboxes; Space ticks the focused one (native); Enter adds; Esc closes
  const focusRow = (from, step) => {
    const boxes = box.current
      ? [...box.current.querySelectorAll('input[type="checkbox"]:not(:disabled)')]
      : [];
    if (boxes.length === 0) return;
    const i = boxes.indexOf(from);
    const next = i === -1 ? (step > 0 ? 0 : boxes.length - 1) : i + step;
    if (next < 0) searchRef.current?.focus();
    else boxes[Math.min(next, boxes.length - 1)].focus();
  };

  useEffect(() => {
    if (open && pendingFocusRef.current) {
      const { from, step } = pendingFocusRef.current;
      pendingFocusRef.current = null;
      focusRow(from, step);
    }
  });

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      if (open) {
        e.stopPropagation();
        e.preventDefault();
        setOpen(false);
        if (document.activeElement !== searchRef.current) {
          suppressFocusOpenRef.current = true;
          searchRef.current?.focus();
        }
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      add();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      const from = e.target.type === "checkbox" ? e.target : null;
      const boxes = box.current
        ? [...box.current.querySelectorAll('input[type="checkbox"]:not(:disabled)')]
        : [];
      if (!open || boxes.length === 0) {
        pendingFocusRef.current = { from, step };
        setOpen(true);
      } else {
        focusRow(from, step);
      }
    }
  };

  return (
    <section className={`${card} p-5`} aria-labelledby="include-collections-title">
      <h2 id="include-collections-title" className={`${cardTitle} mb-1`}>
        Include products from collections
      </h2>
      <p className="mb-4 text-[13px] leading-relaxed text-slate-500">
        Products in the collections you add also show here, and follow them when they change.
      </p>

      {collections.length === 0 ? (
        <p className="text-[13px] text-slate-500">There are no other collections yet.</p>
      ) : (
        <div className="flex items-start gap-2">
          <div ref={box} className="relative min-w-0 flex-1" onKeyDown={onKeyDown}>
            <input
              ref={searchRef}
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-label="Search collections"
              autoComplete="off"
              value={query}
              placeholder="Search collections"
              onFocus={() => {
                if (suppressFocusOpenRef.current) {
                  suppressFocusOpenRef.current = false;
                  return;
                }
                setOpen(true);
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              className={`${inputClass} pr-9`}
            />
            <button
              type="button"
              tabIndex={-1}
              aria-label="Show collections"
              onClick={() => setOpen((o) => !o)}
              className="absolute right-0 top-0 flex h-full w-9 items-center justify-center text-slate-500"
            >
              <ChevronDown className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
            {open && (
              <div
                id={listId}
                className="absolute z-20 mt-1.5 w-full rounded-lg border border-slate-200 bg-white shadow-[0_8px_24px_rgba(24,24,27,0.10)]"
              >
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-1.5 text-[12px]">
                  <button
                    type="button"
                    onClick={selectAllShown}
                    disabled={shownSelectable.length === 0}
                    className="text-slate-600 underline hover:text-orange-600 disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                  >
                    Select all (shown)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicked([])}
                    disabled={validTicks.length === 0}
                    className="text-slate-600 underline hover:text-orange-600 disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                  >
                    Clear
                  </button>
                </div>
                <ul aria-label="Collections to add" className="max-h-60 overflow-y-auto py-1">
                  {shown.map((c) => {
                    const reason = reasons[c.id];
                    const checked = selected.includes(c.id) || ticked.includes(c.id);
                    return (
                      <li key={c.id}>
                        <label
                          className={`flex w-full items-start gap-3 px-3 py-2 text-[14px] transition ${reason ? "cursor-not-allowed text-slate-400" : "cursor-pointer text-ink hover:bg-slate-100"}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={Boolean(reason)}
                            onChange={() => toggle(c.id)}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-orange-600"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{c.name}</span>
                            {c.handle && (
                              <span className="block truncate text-[12px] text-slate-500">
                                /{c.handle}
                              </span>
                            )}
                            {reason && (
                              <span className="block text-[12px] text-slate-500">{reason}</span>
                            )}
                          </span>
                          <span className="shrink-0 text-[12px] text-slate-500">
                            {productsLabel(c.products_count)}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                  {shown.length === 0 && (
                    <li className="px-3 py-2 text-[13px] text-slate-500">No collections match.</li>
                  )}
                </ul>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={add}
            disabled={validTicks.length === 0}
            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-orange-600 px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-orange-600/90 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            {validTicks.length > 0 ? `Add (${validTicks.length})` : "Add"}
          </button>
        </div>
      )}

      {added.length > 0 && (
        <ul
          className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200"
          aria-label="Added collections"
        >
          {added.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-1.5 pl-3 pr-1.5 text-[14px]">
              <span className="min-w-0 flex-1 truncate font-medium text-ink">
                {c.name}
                <span className="font-normal text-slate-500">
                  {c.handle && (
                    <>
                      {" · "}
                      <span>/{c.handle}</span>
                    </>
                  )}
                  {" · "}
                  <span>{productsLabel(c.products_count)}</span>
                </span>
              </span>
              <button
                type="button"
                onClick={() => onChange(selected.filter((id) => id !== c.id))}
                aria-label={`Remove ${c.name}`}
                className={iconButton}
              >
                <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="mt-3 text-[13px] text-orange-700" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- product picker

// Popup with search and checkboxes; Done returns the ticked ids
function ProductPicker({ title, products, selected, onDone, onClose }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(() => new Set(selected));
  const searchRef = useRef(null);

  useEffect(() => {
    searchRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? products.filter(
          (p) => p.title.toLowerCase().includes(q) || (p.sku || "").toLowerCase().includes(q)
        )
      : products;
  }, [products, query]);

  const toggle = (id) =>
    setPicked((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal-navy/30 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="picker-title"
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-xl bg-white shadow-xl sm:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="picker-title" className={cardTitle}>
            {title}
          </h2>
          <button type="button" onClick={onClose} className={iconButton} aria-label="Close">
            <Icon d={ICONS.x} />
          </button>
        </div>

        <div className="border-b border-slate-200 px-5 py-3">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <Icon d={ICONS.search} />
            </span>
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>

        <ul className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {shown.length === 0 && (
            <li className="px-3 py-10 text-center text-[13px] text-slate-500">
              No products found.
            </li>
          )}
          {shown.map((p) => (
            <li key={p.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={picked.has(p.id)}
                  onChange={() => toggle(p.id)}
                  className="h-4 w-4 accent-orange-600"
                />
                <Thumb product={p} size="h-10 w-10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-charcoal-navy">{p.title}</span>
                  <span className="block text-[12px] text-slate-500">
                    {capitalize(p.status)}
                    {p.price ? ` · ${formatPrice(p.price)}` : ""}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3">
          <span className="text-[13px] text-slate-500">{picked.size} selected</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={subtleButton}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onDone([...picked])}
              className="rounded-lg bg-orange-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-orange-600/90"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Thumb({ product, size = "h-full w-full" }) {
  const url = product.images?.[0]?.url;
  return (
    <span
      className={`${size} flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-[rgba(24,24,27,0.22)]`}
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <Icon d={ICONS.image} className="h-5 w-5" />
      )}
    </span>
  );
}

// ---------------------------------------------------------------- page

export default function AdminAddCollection() {
  const { collectionId } = useParams();
  const editing = Boolean(collectionId);
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState(EMPTY_FORM);
  const [initial, setInitial] = useState(EMPTY_FORM); // last saved state, for "changed?" and Discard
  const [allProducts, setAllProducts] = useState([]);
  const [channels, setChannels] = useState([]);
  const [allCollections, setAllCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({}); // field -> message
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState(location.state?.notice || "");
  const [linkedRemoval, setLinkedRemoval] = useState(null); // product awaiting the "this / both" choice
  const [alsoRemove, setAlsoRemove] = useState([]); // [{id, sourceId}] to take out of linked collections on Save
  const [undo, setUndo] = useState(null); // last linked removal, while its message is showing

  const [handleTouched, setHandleTouched] = useState(editing);
  const [seoOpen, setSeoOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [picker, setPicker] = useState(null); // "include" | "exclude"
  const [viewMode, setViewMode] = useState("grid");
  const [statusFilter, setStatusFilter] = useState("all");
  const [filterOpen, setFilterOpen] = useState(false);
  // Server preview of an automated collection, tagged with the conditions it was made for
  const [fetchedPreview, setFetchedPreview] = useState({ key: null, count: 0, products: [] });
  // Products coming from the added collections (nested ones too), tagged with what they were fetched for
  const [fetchedIncluded, setFetchedIncluded] = useState({ key: null, count: 0, products: [] });

  const fileRef = useRef(null);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const dirty = !loading && JSON.stringify(form) !== JSON.stringify(initial);

  // ---- load products, channels and (editing) the collection

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [productsRes, channelsRes, collectionsRes, collectionRes] = await Promise.all([
        apiGet("/api/v1/catalog/products/"),
        apiGet("/api/v1/catalog/sales-channels/"),
        apiGet("/api/v1/catalog/collections/"),
        editing ? apiGet(`/api/v1/catalog/collections/${collectionId}/`) : Promise.resolve(null),
      ]);
      if (cancelled) return;

      const storeChannels = channelsRes.ok ? channelsRes.data || [] : [];
      setAllProducts(productsRes.ok ? productsRes.data || [] : []);
      setChannels(storeChannels);
      // Every other collection of the store, A to Z (a collection can't include itself)
      setAllCollections(
        (Array.isArray(collectionsRes.data) ? collectionsRes.data : [])
          .filter((c) => c.id !== collectionId)
          .sort((a, b) => a.name.localeCompare(b.name))
      );

      let loaded;
      if (editing) {
        if (!collectionRes.ok) {
          setLoadError(collectionRes.error || "This collection couldn't be loaded.");
          setLoading(false);
          return;
        }
        const c = collectionRes.data;
        loaded = {
          ...EMPTY_FORM,
          ...Object.fromEntries(Object.keys(EMPTY_FORM).map((k) => [k, c[k] ?? EMPTY_FORM[k]])),
          rules: (c.rules || []).map(({ field, operator, value }) => ({ field, operator, value })),
          sales_channels: (c.sales_channels || []).map((ch) => ch.id),
        };
      } else {
        // A new collection goes on the Online Store
        loaded = {
          ...EMPTY_FORM,
          sales_channels: storeChannels.filter((ch) => ch.type === "online").map((ch) => ch.id),
        };
      }
      setForm(loaded);
      setInitial(loaded);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [editing, collectionId]);

  // ---- leaving with unsaved changes

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const leave = () => {
    if (!dirty || window.confirm("Leave without saving? Your changes will be lost."))
      navigate(LIST_PATH);
  };

  const discard = () => {
    if (!window.confirm("Discard all unsaved changes?")) return;
    if (!editing) {
      navigate(LIST_PATH);
      return;
    }
    setForm(initial);
    setAlsoRemove([]);
    setUndo(null);
    setErrors({});
    setFormError("");
  };

  useEffect(() => {
    if (!notice) return undefined;
    // A message with an Undo button stays a little longer
    const t = setTimeout(
      () => {
        setNotice("");
        setUndo(null);
      },
      undo ? 8000 : 4000
    );
    return () => clearTimeout(t);
  }, [notice, undo]);

  // ---- removing a product that comes from a linked collection

  // "this collection only": hide it here, the linked collection keeps it.
  // "both": hide it here and take it out of the linked collection when this page is saved.
  const confirmLinkedRemoval = (product, scope) => {
    const sourceId = product.from_collection?.id;
    const already = form.excluded_products.includes(product.id);
    setForm((f) => ({
      ...f,
      excluded_products: already ? f.excluded_products : [...f.excluded_products, product.id],
    }));
    if (scope === "both" && sourceId)
      setAlsoRemove((list) => [
        ...list.filter((a) => a.id !== product.id),
        { id: product.id, sourceId },
      ]);
    setLinkedRemoval(null);
    setUndo({ id: product.id, wasExcluded: already });
    setNotice("Product removed from collection");
  };

  const undoRemoval = () => {
    if (!undo) return;
    if (!undo.wasExcluded)
      setForm((f) => ({
        ...f,
        excluded_products: f.excluded_products.filter((id) => id !== undo.id),
      }));
    setAlsoRemove((list) => list.filter((a) => a.id !== undo.id));
    setUndo(null);
    setNotice("");
  };

  // Takes the product out of a linked collection and of the collections that one includes
  const removeFromLinked = async (collId, productId, seen = new Set()) => {
    if (seen.has(collId) || seen.size >= 10) return true;
    seen.add(collId);
    const url = `/api/v1/catalog/collections/${collId}/`;
    const res = await apiGet(url);
    if (!res.ok) return false;
    const c = res.data;
    let ok = true;
    if (c.type === "manual") {
      if ((c.products || []).includes(productId))
        ok = (await apiPatch(url, { products: c.products.filter((id) => id !== productId) })).ok;
    } else if (!(c.excluded_products || []).includes(productId)) {
      ok = (await apiPatch(url, { excluded_products: [...(c.excluded_products || []), productId] }))
        .ok;
    }
    for (const child of c.include_collections || [])
      ok = (await removeFromLinked(child, productId, seen)) && ok;
    return ok;
  };

  // ---- title -> handle (until the handle is typed by hand)

  const setTitle = (value) =>
    setForm((f) => ({ ...f, name: value, ...(handleTouched ? {} : { handle: slugify(value) }) }));

  // ---- image

  const uploadImage = async (file) => {
    if (!file) return;
    setUploading(true);
    setErrors((e) => ({ ...e, image_url: "" }));
    const res = await apiUpload("/api/v1/catalog/products/images/", "image", file);
    setUploading(false);
    if (res.ok) set("image_url", res.data.url);
    else setErrors((e) => ({ ...e, image_url: res.error }));
    if (fileRef.current) fileRef.current.value = "";
  };

  // ---- products in the collection

  const byId = useMemo(() => Object.fromEntries(allProducts.map((p) => [p.id, p])), [allProducts]);
  const completeRules = form.rules.filter((r) => String(r.value).trim() !== "");

  // Automated: ask the server which products the (unsaved) conditions match
  const rulesKey = JSON.stringify([completeRules, form.match, form.excluded_products]);
  useEffect(() => {
    if (form.type !== "automated" || loading || !completeRules.length) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      const res = await apiPost("/api/v1/catalog/collections/preview/", {
        rules: completeRules,
        match: form.match,
        excluded_products: form.excluded_products,
      });
      if (!live) return;
      setFetchedPreview(
        res.ok ? { key: rulesKey, ...res.data } : { key: rulesKey, count: 0, products: [] }
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesKey, form.type, loading]);
  // Until the preview for the current conditions arrives, keep showing the last one as loading
  const preview = completeRules.length
    ? { ...fetchedPreview, loading: fetchedPreview.key !== rulesKey }
    : { loading: false, count: 0, products: [] };

  // Products from the added collections: asked again whenever the list, the picks or the conditions change,
  // so adding or removing a collection updates the grid before Save
  const added = form.include_collections;
  const includedKey = JSON.stringify([
    added,
    form.type,
    form.type === "manual" ? form.products : [completeRules, form.match, form.excluded_products],
  ]);
  useEffect(() => {
    if (loading || !added.length) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      const res = await apiPost("/api/v1/catalog/collections/preview/", {
        type: form.type,
        rules: completeRules,
        match: form.match,
        excluded_products: form.excluded_products,
        products: form.products,
        include_collections: added,
      });
      if (!live) return;
      setFetchedIncluded(
        res.ok
          ? { key: includedKey, count: res.data.included_count, products: res.data.included }
          : { key: includedKey, count: 0, products: [] }
      );
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [includedKey, loading]);
  const included = added.length
    ? { ...fetchedIncluded, loading: fetchedIncluded.key !== includedKey }
    : { loading: false, count: 0, products: [] };

  // Removed/excluded products are hidden at once; the server preview catches up a moment later
  const hidden = new Set(form.excluded_products);
  const previewShown = preview.products.filter((p) => !hidden.has(p.id));
  const ownItems =
    form.type === "automated" ? previewShown : form.products.map((id) => byId[id]).filter(Boolean);
  const ownCount =
    form.type === "automated"
      ? Math.max(0, preview.count - (preview.products.length - previewShown.length))
      : ownItems.length;
  // Own products first; a product the collection already holds is not listed again as an included one
  const ownIds = new Set(ownItems.map((p) => p.id));
  const includedItems = included.products.filter((p) => !ownIds.has(p.id) && !hidden.has(p.id));
  const items = [...ownItems, ...includedItems];
  const itemCount = ownCount + (included.count - (included.products.length - includedItems.length));
  const countLoading = (form.type === "automated" && preview.loading) || included.loading;
  const shownItems =
    statusFilter === "all" ? items : items.filter((p) => p.status === statusFilter);

  const switchType = (type) =>
    setForm((f) => {
      if (f.type === type) return f;
      // Automated -> manual keeps the products it matched, so nothing disappears by surprise
      const products =
        type === "manual" && !f.products.length ? preview.products.map((p) => p.id) : f.products;
      return { ...f, type, products };
    });

  // ---- conditions

  const addRule = () =>
    set("rules", [...form.rules, { field: "tag", operator: "equals", value: "" }]);
  const updateRule = (i, patch) =>
    set(
      "rules",
      form.rules.map((r, j) => {
        if (j !== i) return r;
        const next = { ...r, ...patch };
        // A new field may not allow the old comparison or value
        if (patch.field) {
          const kind = fieldKind(patch.field);
          if (!OPERATORS_FOR[kind].includes(next.operator)) next.operator = "equals";
          if (kind !== fieldKind(r.field)) next.value = kind === "status" ? "active" : "";
        }
        return next;
      })
    );
  const removeRule = (i) =>
    set(
      "rules",
      form.rules.filter((_, j) => j !== i)
    );

  // ---- publishing

  const onlineIds = channels.filter((ch) => ch.type === "online").map((ch) => ch.id);
  const onOnlineStore = (form.sales_channels || []).some((id) => onlineIds.includes(id));
  const setOnlineStore = (on) =>
    set(
      "sales_channels",
      on
        ? [...new Set([...(form.sales_channels || []), ...onlineIds])]
        : (form.sales_channels || []).filter((id) => !onlineIds.includes(id))
    );

  // ---- save

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = "Title is required.";
    if (form.type === "automated" && !completeRules.length)
      next.rules = "Add at least one condition with a value.";
    return next;
  };

  const save = async () => {
    const found = validate();
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length) {
      setFormError("Please fix the highlighted fields.");
      return;
    }

    setSaving(true);
    let excludedForSave = form.excluded_products;
    if (alsoRemove.length) {
      let allOk = true;
      for (const item of alsoRemove)
        allOk = (await removeFromLinked(item.sourceId, item.id)) && allOk;
      if (!allOk) {
        setSaving(false);
        setFormError("Couldn't remove a product from its linked collection. Try saving again.");
        return;
      }
      // Gone from the linked collection, so the hiding entry here is no longer needed
      excludedForSave = excludedForSave.filter((id) => !alsoRemove.some((a) => a.id === id));
    }
    const body = {
      ...form,
      excluded_products: excludedForSave,
      name: form.name.trim(),
      // A new collection whose address wasn't typed by hand: the server picks the next free one
      // (whisky, whisky-1, ...) since titles may repeat
      handle: !editing && !handleTouched ? "" : slugify(form.handle),
      rules:
        form.type === "automated"
          ? completeRules
          : form.rules.filter((r) => String(r.value).trim() !== ""),
      products: form.type === "manual" ? form.products : undefined,
      sales_channels: form.sales_channels || [],
    };
    const res = editing
      ? await apiPatch(`/api/v1/catalog/collections/${collectionId}/`, body)
      : await apiPost("/api/v1/catalog/collections/", body);
    setSaving(false);

    if (!res.ok) {
      const fieldErrors = { ...res.fieldErrors };
      if (fieldErrors.rules && typeof fieldErrors.rules !== "string")
        fieldErrors.rules = "Check the conditions.";
      setErrors(fieldErrors);
      if (fieldErrors.handle) setSeoOpen(true);
      setFormError(res.formError || "Couldn't save the collection. Check the highlighted fields.");
      return;
    }

    const c = res.data;
    const saved = {
      ...form,
      name: c.name,
      handle: c.handle,
      rules: (c.rules || []).map(({ field, operator, value }) => ({ field, operator, value })),
      products: form.type === "manual" ? c.products : form.products,
      excluded_products: excludedForSave,
      include_collections: c.include_collections || [],
      sales_channels: (c.sales_channels || []).map((ch) => ch.id),
    };
    setForm(saved);
    setInitial(saved);
    setHandleTouched(true);
    setErrors({});
    setAlsoRemove([]);
    setUndo(null);
    if (editing) {
      const removedProduct =
        form.type === "manual" &&
        (initial.products || []).some((id) => !(saved.products || []).includes(id));
      setNotice(removedProduct ? "Product removed from collection" : "Collection saved");
    } else
      navigate(`${LIST_PATH}/${c.id}`, { replace: true, state: { notice: "Collection created" } });
  };

  // ---- search engine listing

  const store = getActiveStore(getSession());
  const storeUrl = storeBaseUrl(store);
  const collectionUrl = `${storeUrl}/collections/${slugify(form.handle) || "collection-handle"}`;
  const seoTitle = form.seo_title || form.name || "Collection title";
  const seoDescription =
    form.seo_description ||
    plainText(form.description) ||
    "Add a description to see how this collection appears in search results.";

  const pageTitle = editing ? initial.name || "Edit collection" : "Add collection";
  const excludedProducts = form.excluded_products.map((id) => byId[id]).filter(Boolean);

  // ---------------------------------------------------------------- render

  return (
    <div
      className="min-h-screen overflow-x-clip bg-slate-100 font-sans text-charcoal-navy"
      style={{ overflowX: "clip" }}
    >
      <AdminHeader />
      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        <AdminSidebar />

        <main className="min-w-0 mx-auto w-full max-w-275 flex-1 px-4 py-6 sm:px-8 sm:py-8 admin-help-pad">
          {/* Top bar */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={leave}
                className={iconButton}
                aria-label="Back to collections"
              >
                <Icon d={ICONS.back} />
              </button>
              <h1 className="truncate text-[20px] font-semibold tracking-tight">{pageTitle}</h1>
              {editing && !loading && !loadError && (
                <span className="rounded-full bg-[rgba(24,24,27,0.06)] px-2 py-0.5 text-[12px] font-medium text-slate-600">
                  {capitalize(initial.status)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={discard}
                disabled={!dirty || saving}
                className={subtleButton}
              >
                Discard
              </button>
              <button
                type="button"
                onClick={save}
                disabled={!dirty || saving || loading}
                className="rounded-lg bg-orange-600 px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-orange-600/90 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-[rgba(24,24,27,0.5)]"
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>

          {/* Messages */}
          <div aria-live="polite">
            {notice && (
              // Floats at the bottom of the viewport so it's seen wherever the page is scrolled
              <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
                <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-300 bg-white py-2.5 pl-4 pr-2 text-[14px] shadow-lg">
                  <span className="inline-flex items-center gap-1.5">
                    <LineIcon name="check" className="h-3.5 w-3.5" />
                    {notice}
                  </span>
                  {undo && (
                    <button
                      type="button"
                      onClick={undoRemoval}
                      className="font-semibold text-orange-600 hover:text-orange-700"
                    >
                      Undo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotice("")}
                    className={iconButton}
                    aria-label="Dismiss"
                  >
                    <Icon d={ICONS.x} />
                  </button>
                </div>
              </div>
            )}
            {formError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
              >
                {formError}
              </div>
            )}
          </div>

          {loadError ? (
            <div className={`${card} text-center`}>
              <p className="text-[14px] text-slate-600">{loadError}</p>
              <button
                type="button"
                onClick={() => navigate(LIST_PATH)}
                className={`${subtleButton} mt-4`}
              >
                Back to collections
              </button>
            </div>
          ) : loading ? (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="space-y-6">
                {[220, 260, 90].map((h) => (
                  <div key={h} className={`${card} animate-pulse`} style={{ height: h }} />
                ))}
              </div>
              <div className={`${card} h-48 animate-pulse`} />
            </div>
          ) : (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              {/* ---------------- main column ---------------- */}
              <div className="min-w-0 space-y-6">
                {/* Title, description, image */}
                <section className={card} aria-label="Title and description">
                  <div className="flex flex-col gap-6 sm:flex-row">
                    <div className="shrink-0">
                      {form.image_url ? (
                        <div className="w-full sm:w-36">
                          <div className="aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                            <img
                              src={form.image_url}
                              alt="Collection"
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="mt-2 flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => fileRef.current?.click()}
                              className={`${subtleButton} flex-1 px-2 py-1.5 text-[12px]`}
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              onClick={() => set("image_url", "")}
                              className={`${subtleButton} flex-1 px-2 py-1.5 text-[12px]`}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          disabled={uploading}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            uploadImage(e.dataTransfer.files?.[0]);
                          }}
                          className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[rgba(24,24,27,0.22)] bg-slate-50 text-slate-500 transition hover:border-[rgba(24,24,27,0.5)] hover:bg-white sm:w-36"
                        >
                          <Icon d={ICONS.upload} className="h-5 w-5" />
                          <span className="text-[12px]">
                            {uploading ? "Uploading…" : "Add image"}
                          </span>
                        </button>
                      )}
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => uploadImage(e.target.files?.[0])}
                      />
                      {errors.image_url && (
                        <p className="mt-2 text-[12px] text-red-600 sm:w-36">{errors.image_url}</p>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-4">
                      <div>
                        <label htmlFor="collection-title" className={labelClass}>
                          Title
                        </label>
                        <input
                          id="collection-title"
                          value={form.name}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g. Summer collection"
                          maxLength={255}
                          aria-invalid={Boolean(errors.name)}
                          className={`${inputClass} ${errors.name ? "border-red-400" : ""}`}
                          autoFocus={!editing}
                        />
                        {errors.name && (
                          <p className="mt-1.5 text-[12px] text-red-600">{errors.name}</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="collection-description" className={labelClass}>
                          Description
                        </label>
                        <RichTextEditor
                          id="collection-description"
                          value={form.description}
                          onChange={(html) => set("description", html)}
                          placeholder="Tell customers about this collection"
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Collection items */}
                <section className={card} aria-labelledby="items-title">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h2 id="items-title" className={cardTitle}>
                        Collection items
                      </h2>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-medium text-slate-600">
                        {countLoading ? "…" : itemCount}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div
                        className="flex rounded-lg border border-slate-200 p-0.5"
                        role="radiogroup"
                        aria-label="View"
                      >
                        {["grid", "list"].map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            role="radio"
                            aria-checked={viewMode === mode}
                            aria-label={`${capitalize(mode)} view`}
                            onClick={() => setViewMode(mode)}
                            className={`flex h-7 w-7 items-center justify-center rounded-md ${viewMode === mode ? "bg-slate-100 text-charcoal-navy" : "text-slate-400 hover:text-slate-600"}`}
                          >
                            <Icon d={ICONS[mode]} />
                          </button>
                        ))}
                      </div>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setFilterOpen((o) => !o)}
                          aria-expanded={filterOpen}
                          aria-label="Filter"
                          className={iconButton}
                        >
                          <Icon d={ICONS.filter} />
                        </button>
                        {filterOpen && (
                          <div className="absolute right-0 top-9 z-20 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                            <p className="px-2.5 py-1.5 text-[12px] font-medium text-slate-500">
                              Product status
                            </p>
                            {["all", ...PRODUCT_STATUSES].map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => {
                                  setStatusFilter(s);
                                  setFilterOpen(false);
                                }}
                                className={`block w-full rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-slate-50 ${statusFilter === s ? "font-semibold" : ""}`}
                              >
                                {s === "all" ? "All" : capitalize(s)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {statusFilter !== "all" && (
                    <div className="mb-4">
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-50 py-1 pl-3 pr-1 text-[12px] text-[rgba(24,24,27,0.88)]">
                        Status: {capitalize(statusFilter)}
                        <button
                          type="button"
                          onClick={() => setStatusFilter("all")}
                          className="rounded-full p-0.5 hover:bg-[rgba(24,24,27,0.06)]"
                          aria-label="Clear status filter"
                        >
                          <Icon d={ICONS.x} className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </div>
                  )}

                  {items.length === 0 ? (
                    <div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden="true">
                        {[0, 1, 2, 3].map((i) => (
                          <div key={i} className="rounded-xl border border-slate-100 p-2.5">
                            <div className="mb-2.5 aspect-square rounded-lg bg-brand-cream-100" />
                            <div className="mb-1.5 h-2.5 w-3/4 rounded bg-slate-100" />
                            <div className="h-2 w-1/3 rounded bg-brand-cream-100" />
                          </div>
                        ))}
                      </div>
                      <p className="mt-5 text-center text-[13px] text-slate-500">
                        {countLoading
                          ? "Finding matching products…"
                          : "Add conditions or products to populate your collection"}
                      </p>
                    </div>
                  ) : shownItems.length === 0 ? (
                    <p className="py-10 text-center text-[13px] text-slate-500">
                      No {statusFilter} products in this collection.
                    </p>
                  ) : viewMode === "grid" ? (
                    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                      {shownItems.map((p) => (
                        <li
                          key={p.id}
                          className="group relative rounded-xl border border-slate-200 p-2.5"
                        >
                          <div className="mb-2.5 aspect-square">
                            <Thumb product={p} />
                          </div>
                          <p className="truncate text-[13px] font-medium text-charcoal-navy">
                            {p.title}
                          </p>
                          <p className="text-[12px] text-slate-500">
                            {formatPrice(p.price) || "—"}
                            {p.status !== "active" && <span> · {capitalize(p.status)}</span>}
                          </p>
                          {p.from_collection && (
                            <p className="mt-1 truncate text-[11px] text-slate-500">
                              from {p.from_collection.name}
                            </p>
                          )}
                          <ItemAction
                            product={p}
                            type={form.type}
                            form={form}
                            set={set}
                            onLinked={setLinkedRemoval}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {shownItems.map((p) => (
                        <li
                          key={p.id}
                          className="group relative flex items-center gap-3 px-3 py-2.5"
                        >
                          <Thumb product={p} size="h-10 w-10" />
                          <span className="min-w-0 flex-1 truncate text-[14px]">
                            {p.title}
                            {p.from_collection && (
                              <span className="ml-2 text-[11px] text-slate-500">
                                from {p.from_collection.name}
                              </span>
                            )}
                          </span>
                          <span className="hidden text-[12px] text-slate-500 sm:inline">
                            {capitalize(p.status)}
                          </span>
                          <span className="w-20 text-right text-[13px] text-slate-600">
                            {formatPrice(p.price) || "—"}
                          </span>
                          <ItemAction
                            product={p}
                            type={form.type}
                            form={form}
                            set={set}
                            onLinked={setLinkedRemoval}
                            inline
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  {((form.type === "automated" && preview.count > preview.products.length) ||
                    included.count > included.products.length) && (
                    <p className="mt-3 text-[12px] text-slate-500">
                      Showing the first {items.length} of {itemCount} products.
                    </p>
                  )}
                </section>

                {/* Theme template */}
                <section className={card}>
                  <label htmlFor="theme-template" className={`${cardTitle} mb-3 block`}>
                    Theme template
                  </label>
                  <select
                    id="theme-template"
                    value={form.theme_template}
                    onChange={(e) => set("theme_template", e.target.value)}
                    className={inputClass}
                  >
                    {[...new Set([...TEMPLATES, form.theme_template].filter(Boolean))].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </section>

                {/* Search engine listing */}
                <section className={card} aria-labelledby="seo-title">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 id="seo-title" className={cardTitle}>
                      Search engine listing
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSeoOpen((o) => !o)}
                      aria-expanded={seoOpen}
                      aria-label="Edit search engine listing"
                      className={iconButton}
                    >
                      <Icon d={ICONS.edit} />
                    </button>
                  </div>

                  <div className="space-y-0.5">
                    <p className="truncate text-[16px] text-[#B08D57]">{seoTitle}</p>
                    <p className="truncate text-[13px] text-slate-600">{collectionUrl}</p>
                    <p className="line-clamp-2 text-[13px] text-slate-500">{seoDescription}</p>
                  </div>

                  {seoOpen && (
                    <div className="mt-5 space-y-4 border-t border-slate-100 pt-5">
                      <div>
                        <label htmlFor="seo-page-title" className={labelClass}>
                          Page title
                        </label>
                        <input
                          id="seo-page-title"
                          value={form.seo_title}
                          onChange={(e) => set("seo_title", e.target.value.slice(0, 70))}
                          placeholder={form.name || "Collection title"}
                          maxLength={70}
                          className={inputClass}
                        />
                        <p className="mt-1 text-[12px] text-slate-400">
                          {form.seo_title.length} of 70 characters used
                        </p>
                      </div>
                      <div>
                        <label htmlFor="seo-description" className={labelClass}>
                          Meta description
                        </label>
                        <textarea
                          id="seo-description"
                          value={form.seo_description}
                          onChange={(e) => set("seo_description", e.target.value.slice(0, 160))}
                          rows={3}
                          placeholder={
                            plainText(form.description) || "A short summary for search results"
                          }
                          maxLength={160}
                          className={`${inputClass} resize-y`}
                        />
                        <p className="mt-1 text-[12px] text-slate-400">
                          {form.seo_description.length} of 160 characters used
                        </p>
                      </div>
                      <div>
                        <label htmlFor="seo-handle" className={labelClass}>
                          URL handle
                        </label>
                        <div
                          className={`flex items-center overflow-hidden rounded-lg border bg-white focus-within:border-charcoal-navy ${errors.handle ? "border-red-400" : "border-slate-300"}`}
                        >
                          <span className="hidden max-w-[45%] truncate border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-500 sm:block">
                            {storeUrl}/collections/
                          </span>
                          <input
                            id="seo-handle"
                            value={form.handle}
                            onChange={(e) => {
                              setHandleTouched(true);
                              set("handle", e.target.value.toLowerCase().replace(/\s+/g, "-"));
                            }}
                            onBlur={() => set("handle", slugify(form.handle) || slugify(form.name))}
                            aria-invalid={Boolean(errors.handle)}
                            className="min-w-0 flex-1 px-3 py-2.5 text-[14px] outline-none"
                          />
                        </div>
                        {errors.handle && (
                          <p className="mt-1.5 text-[12px] text-red-600">{errors.handle}</p>
                        )}
                        {!editing && !handleTouched && !errors.handle && (
                          <p className="mt-1.5 text-[12px] text-slate-500">
                            Titles can repeat. If this address is taken, the next free one (for
                            example {slugify(form.name) || "title"}-1) is used when you save, and
                            you can change it.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* ---------------- side column ---------------- */}
              <div className="min-w-0 space-y-6">
                {/* Products: manual or automated */}
                <section className={`${card} p-5`} aria-labelledby="products-title">
                  <h2 id="products-title" className={`${cardTitle} mb-3`}>
                    Products
                  </h2>

                  <div
                    className="mb-4 grid grid-cols-2 rounded-lg bg-slate-100 p-0.5"
                    role="radiogroup"
                    aria-label="Collection type"
                  >
                    {[
                      ["manual", "Manual"],
                      ["automated", "Automated"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={form.type === value}
                        onClick={() => switchType(value)}
                        className={`rounded-md py-1.5 text-[13px] font-medium transition ${form.type === value ? "bg-white text-charcoal-navy shadow-sm" : "text-slate-500 hover:text-charcoal-navy"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {form.type === "manual" ? (
                    <>
                      <p className="mb-3 text-[13px] text-slate-500">Pick products one by one.</p>
                      <button
                        type="button"
                        onClick={() => setPicker("include")}
                        className={`${subtleButton} w-full`}
                      >
                        <Icon d={ICONS.plus} /> Add products
                      </button>
                      {form.products.length > 0 && (
                        <p className="mt-3 text-[12px] text-slate-500">
                          {form.products.length} product{form.products.length === 1 ? "" : "s"}{" "}
                          selected
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <fieldset className="mb-4">
                        <legend className="mb-2 text-[13px] text-slate-600">
                          Products must match
                        </legend>
                        <div className="flex gap-4">
                          {[
                            ["all", "all conditions"],
                            ["any", "any condition"],
                          ].map(([value, label]) => (
                            <label
                              key={value}
                              className="flex cursor-pointer items-center gap-2 text-[13px]"
                            >
                              <input
                                type="radio"
                                name="match"
                                checked={form.match === value}
                                onChange={() => set("match", value)}
                                className="accent-orange-600"
                              />
                              {label}
                            </label>
                          ))}
                        </div>
                      </fieldset>

                      <ul className="mb-3 space-y-3">
                        {form.rules.map((rule, i) => {
                          const kind = fieldKind(rule.field);
                          return (
                            <li key={i} className="rounded-lg border border-slate-200 p-3">
                              <div className="mb-2 flex items-center gap-2">
                                <select
                                  value={rule.field}
                                  onChange={(e) => updateRule(i, { field: e.target.value })}
                                  aria-label={`Condition ${i + 1} field`}
                                  className={`${inputClass} py-2 text-[13px]`}
                                >
                                  {RULE_FIELDS.map((f) => (
                                    <option key={f.value} value={f.value}>
                                      {f.label}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => removeRule(i)}
                                  className={iconButton}
                                  aria-label={`Remove condition ${i + 1}`}
                                >
                                  <Icon d={ICONS.x} />
                                </button>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <select
                                  value={rule.operator}
                                  onChange={(e) => updateRule(i, { operator: e.target.value })}
                                  aria-label={`Condition ${i + 1} comparison`}
                                  className={`${inputClass} py-2 text-[13px]`}
                                >
                                  {OPERATORS_FOR[kind].map((op) => (
                                    <option key={op} value={op}>
                                      {OPERATORS[op]}
                                    </option>
                                  ))}
                                </select>
                                {kind === "status" ? (
                                  <select
                                    value={rule.value || "active"}
                                    onChange={(e) => updateRule(i, { value: e.target.value })}
                                    aria-label={`Condition ${i + 1} value`}
                                    className={`${inputClass} py-2 text-[13px]`}
                                  >
                                    {PRODUCT_STATUSES.map((s) => (
                                      <option key={s} value={s}>
                                        {capitalize(s)}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type={kind === "number" ? "number" : "text"}
                                    inputMode={kind === "number" ? "decimal" : undefined}
                                    value={rule.value}
                                    onChange={(e) => updateRule(i, { value: e.target.value })}
                                    placeholder={kind === "number" ? "0" : "Value"}
                                    aria-label={`Condition ${i + 1} value`}
                                    className={`${inputClass} py-2 text-[13px]`}
                                  />
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                      {errors.rules && (
                        <p className="mb-3 text-[12px] text-red-600">{errors.rules}</p>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={addRule} className={subtleButton}>
                          <Icon d={ICONS.plus} /> Add condition
                        </button>
                        <button
                          type="button"
                          onClick={() => setPicker("exclude")}
                          className={subtleButton}
                        >
                          <Icon d={ICONS.minus} /> Exclude
                        </button>
                      </div>

                      {excludedProducts.length > 0 && (
                        <div className="mt-4 border-t border-slate-100 pt-3">
                          <p className="mb-2 text-[12px] font-medium text-slate-600">
                            Excluded ({excludedProducts.length})
                          </p>
                          <ul className="space-y-1">
                            {excludedProducts.map((p) => (
                              <li
                                key={p.id}
                                className="flex items-center justify-between gap-2 text-[13px]"
                              >
                                <span className="truncate">{p.title}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    set(
                                      "excluded_products",
                                      form.excluded_products.filter((id) => id !== p.id)
                                    )
                                  }
                                  className="shrink-0 text-[12px] text-slate-600 underline hover:text-orange-600"
                                >
                                  Include
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}
                </section>

                <IncludeCollectionsPicker
                  collections={allCollections}
                  selected={form.include_collections}
                  currentId={collectionId}
                  error={errors.include_collections}
                  onChange={(ids) => set("include_collections", ids)}
                />

                {/* Publishing */}
                <section className={`${card} p-5`} aria-labelledby="publishing-title">
                  <h2 id="publishing-title" className={`${cardTitle} mb-4`}>
                    Publishing
                  </h2>

                  <label htmlFor="collection-status" className={labelClass}>
                    Status
                  </label>
                  <select
                    id="collection-status"
                    value={form.status}
                    onChange={(e) => set("status", e.target.value)}
                    className={`${inputClass} mb-4`}
                  >
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                  </select>

                  <p className="mb-2 text-[13px] font-medium text-slate-600">Sales channels</p>
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5">
                    <span className="text-[14px]">Online Store</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={onOnlineStore}
                      aria-label="Show on the Online Store"
                      disabled={!onlineIds.length}
                      onClick={() => setOnlineStore(!onOnlineStore)}
                      className={`relative h-5 w-9 rounded-full transition ${onOnlineStore ? "bg-charcoal-navy" : "bg-slate-300"} disabled:opacity-40`}
                    >
                      <span
                        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${onOnlineStore ? "left-4.5" : "left-0.5"}`}
                      />
                    </button>
                  </div>
                  <p className="mt-3 text-[12px] leading-relaxed text-slate-500">
                    {form.status === "draft"
                      ? "Draft collections are hidden from your store."
                      : onOnlineStore
                        ? "Visible on your store."
                        : "Hidden from your store until it's on the Online Store."}
                  </p>
                </section>
              </div>
            </div>
          )}
        </main>
      </div>

      {linkedRemoval && (
        <LinkedRemovalDialog
          product={linkedRemoval}
          thisName={form.name.trim() || "this collection"}
          onCancel={() => setLinkedRemoval(null)}
          onConfirm={(scope) => confirmLinkedRemoval(linkedRemoval, scope)}
        />
      )}

      {picker && (
        <ProductPicker
          title={picker === "include" ? "Add products" : "Exclude products"}
          products={allProducts}
          selected={picker === "include" ? form.products : form.excluded_products}
          onClose={() => setPicker(null)}
          onDone={(ids) => {
            set(picker === "include" ? "products" : "excluded_products", ids);
            setPicker(null);
          }}
        />
      )}
    </div>
  );
}

// Asks how to remove a product that this collection shows through a linked collection
function LinkedRemovalDialog({ product, thisName, onCancel, onConfirm }) {
  const [scope, setScope] = useState("this");
  const linkedName = product.from_collection?.name || "the linked collection";
  const titleId = useId();
  const choices = [
    { value: "this", label: `Remove from this collection only (it stays in ${linkedName})` },
    { value: "both", label: `Remove from both ${thisName} and ${linkedName}` },
  ];

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-navy/30 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
      >
        <h2 id={titleId} className={cardTitle}>
          Remove {product.title}?
        </h2>
        <div className="mt-4 space-y-2" role="radiogroup" aria-labelledby={titleId}>
          {choices.map((c) => (
            <label
              key={c.value}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-[14px] hover:bg-slate-50"
            >
              <input
                type="radio"
                name="linked-removal-scope"
                checked={scope === c.value}
                onChange={() => setScope(c.value)}
                className="mt-0.5 h-4 w-4 accent-orange-600"
              />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={subtleButton}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(scope)}
            className="rounded-lg bg-orange-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-orange-600/90"
          >
            Remove
          </button>
        </div>
      </div>
    </div>
  );
}

// Remove (manual) or exclude (automated) one product, from its card or row
function ItemAction({ product, type, form, set, onLinked, inline = false }) {
  const linked = Boolean(product.from_collection);
  const manual = type === "manual" || linked;
  const label = manual ? `Remove ${product.title}` : `Exclude ${product.title}`;
  const run = useCallback(() => {
    // A product that comes from a linked collection: ask whether to keep it there
    if (linked) onLinked?.(product);
    else if (manual)
      set(
        "products",
        form.products.filter((id) => id !== product.id)
      );
    else set("excluded_products", [...form.excluded_products, product.id]);
  }, [linked, onLinked, product, manual, form.products, form.excluded_products, set]);

  return (
    <button
      type="button"
      onClick={run}
      aria-label={label}
      title={manual ? "Remove" : "Exclude"}
      className={
        inline
          ? iconButton
          : "absolute right-3.5 top-3.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-slate-600 opacity-100 shadow-sm transition hover:text-orange-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
      }
    >
      <Icon d={manual ? ICONS.x : ICONS.minus} />
    </button>
  );
}
