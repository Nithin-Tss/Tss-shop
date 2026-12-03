import { useContext, useEffect, useRef, useState } from "react";
import { Trash2, ChevronUp, ChevronDown } from "lucide-react";
import LinkField from "@/components/LinkField";
import { listMenus } from "@/lib/themeApi";
import { inputClass } from "@/pages/AdminCustomizeShared";
import { StorePagesContext, BlogPostsContext } from "./AdminCustomizeFieldsContexts";

export function LinkPicker({ value, collections, products, onChange, label }) {
  const pages = useContext(StorePagesContext);
  const posts = useContext(BlogPostsContext);

  return (
    <LinkField
      value={value}
      onChange={onChange}
      collections={collections}
      products={products}
      pages={pages}
      posts={posts}
      label={label}
    />
  );
}

// Shopify-style list of links: a label and a link picker per row. Stored as one
// "Label | /link" line per row, which is what the theme's sections read.
export function parseMenuLines(text) {
  return String(text || "")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const i = line.indexOf("|");
      return i === -1
        ? { label: line.trim(), url: "" }
        : { label: line.slice(0, i).trim(), url: line.slice(i + 1).trim() };
    });
}

export function menuLinesText(rows) {
  return rows
    .filter((r) => r.label || r.url)
    .map((r) => `${r.label} | ${r.url}`)
    .join("\n");
}

export function MenuLinksEditor({ value, collections, products, onChange, label }) {
  const pages = useContext(StorePagesContext);
  const posts = useContext(BlogPostsContext);
  const [rows, setRows] = useState(() => parseMenuLines(value));
  const emitted = useRef(menuLinesText(rows));

  // Take in a change made elsewhere (the code editor, undo), not our own echo
  useEffect(() => {
    if ((value || "") !== emitted.current) {
      emitted.current = value || "";
      setRows(parseMenuLines(value));
    }
  }, [value]);

  const commit = (next) => {
    setRows(next);
    emitted.current = menuLinesText(next);
    onChange(emitted.current);
  };

  const update = (index, patch) =>
    commit(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const move = (index, step) => {
    const to = index + step;
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    [next[index], next[to]] = [next[to], next[index]];
    commit(next);
  };

  return (
    <div className="grid gap-2">
      {rows.map((row, i) => (
        <div key={i} className="grid gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex items-center gap-1.5">
            <input
              className={inputClass}
              value={row.label}
              placeholder="Link label"
              aria-label={`${label}: label ${i + 1}`}
              onChange={(e) => update(i, { label: e.target.value })}
            />
            <button
              type="button"
              onClick={() => move(i, -1)}
              disabled={i === 0}
              className="rounded p-1 text-slate-600 hover:text-orange-600 disabled:opacity-30"
              aria-label="Move link up"
            >
              <ChevronUp className="h-4 w-4" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => move(i, 1)}
              disabled={i === rows.length - 1}
              className="rounded p-1 text-slate-600 hover:text-orange-600 disabled:opacity-30"
              aria-label="Move link down"
            >
              <ChevronDown className="h-4 w-4" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => commit(rows.filter((_, j) => j !== i))}
              className="rounded p-1 text-slate-600 hover:text-red-600"
              aria-label="Delete link"
            >
              <Trash2 className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
          <LinkField
            value={row.url}
            onChange={(url) => update(i, { url })}
            collections={collections}
            products={products}
            pages={pages}
            posts={posts}
            label={`${label}: link ${i + 1}`}
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() => commit([...rows, { label: "", url: "" }])}
        className="flex h-10 items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 text-sm font-medium text-violet-600 hover:bg-slate-100"
      >
        <span aria-hidden="true">+</span> Add link
      </button>
    </div>
  );
}

// A menu from Admin > Menus: the section follows it when the menu changes. Stored as the menu's handle (or its id).
export function MenuPicker({ value, onChange, label }) {
  const [menus, setMenus] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listMenus()
      .then((list) => !cancelled && setMenus(Array.isArray(list) ? list : []))
      .catch(() => !cancelled && setMenus([]));
    return () => {
      cancelled = true;
    };
  }, []);

  const key = (menu) => menu.handle || menu.id;
  const missing =
    Boolean(value) && menus !== null && !menus.some((m) => key(m) === value || m.id === value);

  return (
    <div className="grid gap-1.5">
      <select
        className={inputClass}
        value={value || ""}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{menus === null ? "Loading menus..." : "Choose a menu"}</option>
        {missing && <option value={value}>{value} (not found)</option>}
        {(menus || []).map((menu) => (
          <option key={menu.id} value={key(menu)}>
            {menu.name}
            {menu.items_count ? ` (${menu.items_count} items)` : ""}
          </option>
        ))}
      </select>

      {menus !== null && !menus.length && (
        <p className="text-[11px] leading-snug text-slate-600">
          You have no menus yet. Make one in{" "}
          <a className="underline" href="/admin/online-store/content/menus">
            Online Store &gt; Menus
          </a>
          .
        </p>
      )}
    </div>
  );
}
