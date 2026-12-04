import { useEffect, useRef, useState } from "react";
import AdminSidebar, { AdminHeader, PageIcon } from "@/components/AdminSidebar";
import { RichTextEditor } from "@/pages/AdminAddCollection";
import {
  bulkStorePages,
  deleteStorePage,
  listPageTemplates,
  listStorePages,
  saveStorePage,
} from "@/lib/themeApi";
import { announceThemeChange } from "@/lib/themeSync";

// ---------------------------------------------------------------- pages
// /admin/online-store/pages: write, show/hide and delete the store's pages (About us, Shipping policy, ...).
// Visible pages appear at /pages/<handle>; the theme's Page template (templates/page.liquid) shows them.

const EMPTY_PAGE = {
  title: "",
  handle: "",
  body: "",
  status: "hidden",
  template: "",
  seo_title: "",
  seo_description: "",
};

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-orange-600";
const fieldLabel = "mb-1 block text-[13px] font-medium text-slate-600";

const pageDate = (value) => (value ? new Date(value).toLocaleDateString() : "");

// Template dropdown: "Default page" first, then each theme template, a check on the chosen one
function TemplatePicker({ templates, value, onChange }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const options = [
    { value: "", label: "Default page" },
    ...templates
      .filter((t) => t.key !== "page")
      .map((t) => ({ value: t.key, label: t.key.slice("page.".length) })),
  ];
  const current = options.find((o) => o.value === (value || "")) || options[0];

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`${fieldClass} flex items-center justify-between text-left`}
      >
        <span className="truncate">{current.label}</span>
        <span aria-hidden="true" className="text-xs text-slate-600">
          &#9662;
        </span>
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
        >
          {options.map((o) => {
            const chosen = o.value === current.value;
            return (
              <li key={o.value || "default"} role="option" aria-selected={chosen}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 ${chosen ? "bg-slate-100 font-medium" : ""}`}
                >
                  <span className="w-4 text-center">{chosen ? "\u2713" : ""}</span>
                  <span className="truncate">{o.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function AdminPages() {
  const [pages, setPages] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // null: the list; {}: a new page; a page: editing it
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_PAGE);
  const [busy, setBusy] = useState(false);
  // The theme's page templates (Page, About, Contact, ...): a page picks the one that shows it
  const [templates, setTemplates] = useState([]);
  // The search engine listing starts as a summary; the pencil opens its fields
  const [seoOpen, setSeoOpen] = useState(false);
  // Ids ticked in the list, for the bulk bar
  const [selected, setSelected] = useState(() => new Set());

  useEffect(() => {
    listStorePages()
      .then(setPages)
      .catch((e) => setError(e.message));
    listPageTemplates()
      .then((r) => setTemplates(r.templates))
      .catch(() => setTemplates([]));
  }, []);

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  function open(page) {
    setEditing(page);
    setError("");
    setNotice("");
    setForm(page.id ? { ...EMPTY_PAGE, ...page } : EMPTY_PAGE);
    setSeoOpen(false);
    setSelected(new Set());
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const saved = await saveStorePage(editing.id, form);
      setPages((list) => [saved, ...(list || []).filter((p) => p.id !== saved.id)]);
      setEditing(saved);
      setForm({ ...EMPTY_PAGE, ...saved });
      setNotice(
        saved.status === "visible" ? "Saved. The page is live on your store." : "Saved as hidden."
      );
      // A new page brings its own template: refresh the list, and tell the open Customize / code editors
      listPageTemplates()
        .then((r) => setTemplates(r.templates))
        .catch(() => {});
      // An open Customize editor shows the page in its preview
      announceThemeChange("pages");
      announceThemeChange("settings");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${editing.title}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await deleteStorePage(editing.id);
      setPages((list) => list.filter((p) => p.id !== editing.id));
      setEditing(null);
      setNotice("Page deleted.");
      announceThemeChange("pages");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const allSelected = !!pages && pages.length > 0 && pages.every((p) => selected.has(p.id));

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(pages.map((p) => p.id)));
  }

  // Set the ticked pages visible / hidden, or delete them, then reload the list
  async function bulk(action) {
    const ids = [...selected];
    if (!ids.length || busy) return;
    const n = ids.length;
    const noun = `${n} page${n === 1 ? "" : "s"}`;
    if (action === "delete" && !window.confirm(`Delete ${noun}? This can't be undone.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await bulkStorePages(ids, action);
      const done = `${result.count} page${result.count === 1 ? "" : "s"}`;
      setNotice(
        action === "delete"
          ? `${done} deleted.`
          : `${done} set as ${action === "visible" ? "visible" : "hidden"}.`
      );
      setSelected(new Set());
      setPages(await listStorePages());
      // An open Customize editor shows the pages in its preview
      announceThemeChange("pages");
      if (action === "delete") announceThemeChange("settings");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-ink" style={{ overflowX: "clip" }}>
      <AdminHeader />
      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        <AdminSidebar />
        <main className="min-w-0 max-w-full flex-1 overflow-hidden bg-slate-100 px-4 sm:px-6 py-6 lg:px-8 admin-help-pad">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="flex items-center gap-2.5 text-[22px] font-bold text-ink">
              <PageIcon name="pages" />
              {editing ? (editing.id ? "Edit page" : "Add page") : "Pages"}
            </h1>
            <div className="flex items-center gap-2">
              {editing ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium hover:bg-slate-200"
                  >
                    Back to pages
                  </button>
                  <button
                    type="submit"
                    form="page-form"
                    disabled={busy}
                    className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600/90 disabled:opacity-50"
                  >
                    {busy ? "Saving..." : "Save"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => open({})}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600/90"
                >
                  Add page
                </button>
              )}
            </div>
          </div>

          {error && (
            <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>
          )}
          {notice && (
            <p className="mt-4 rounded-lg bg-green-50 px-4 py-2 text-sm text-green-800">{notice}</p>
          )}

          {!editing && (
            <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {pages === null ? (
                <p className="px-6 py-10 text-center text-sm text-slate-600">
                  {error ? "" : "Loading..."}
                </p>
              ) : pages.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <h2 className="text-xl font-semibold">Add your first page</h2>
                  <p className="mt-3 text-sm text-slate-600">
                    Write pages like About us or Shipping policy and show them on your store.
                  </p>
                  <button
                    type="button"
                    onClick={() => open({})}
                    className="mt-5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600/90"
                  >
                    Add page
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  {selected.size > 0 && (
                    <div
                      role="status"
                      className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-100 px-4 py-2.5"
                    >
                      <span className="mr-2 text-sm font-medium">{selected.size} selected</span>
                      <button
                        type="button"
                        onClick={() => bulk("visible")}
                        disabled={busy}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium hover:border-orange-600 disabled:opacity-50"
                      >
                        Set as visible
                      </button>
                      <button
                        type="button"
                        onClick={() => bulk("hidden")}
                        disabled={busy}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium hover:border-orange-600 disabled:opacity-50"
                      >
                        Set as hidden
                      </button>
                      <button
                        type="button"
                        onClick={() => bulk("delete")}
                        disabled={busy}
                        className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelected(new Set())}
                        disabled={busy}
                        className="ml-auto text-sm text-slate-600 underline disabled:opacity-50"
                      >
                        Clear selection
                      </button>
                    </div>
                  )}
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="border-b border-slate-200 text-[13px] text-slate-600">
                      <tr>
                        <th className="w-10 py-3 pl-4">
                          <input
                            type="checkbox"
                            aria-label="Select all pages"
                            checked={allSelected}
                            onChange={toggleAll}
                            className="h-4 w-4 accent-orange-600"
                          />
                        </th>
                        <th className="px-4 py-3 font-medium">Title</th>
                        <th className="px-4 py-3 font-medium">Visibility</th>
                        <th className="hidden px-4 py-3 font-medium sm:table-cell">Address</th>
                        <th className="hidden px-4 py-3 font-medium sm:table-cell">Last updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pages.map((page) => (
                        <tr
                          key={page.id}
                          onClick={() => open(page)}
                          className={`cursor-pointer border-b border-[rgba(24,24,27,0.06)] last:border-0 hover:bg-slate-100 ${selected.has(page.id) ? "bg-slate-100" : ""}`}
                        >
                          <td className="w-10 py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={`Select ${page.title}`}
                              checked={selected.has(page.id)}
                              onChange={() => toggleOne(page.id)}
                              className="h-4 w-4 accent-orange-600"
                            />
                          </td>
                          <td className="px-4 py-3 font-medium">{page.title}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${page.status === "visible" ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}
                            >
                              {page.status === "visible" ? "Visible" : "Hidden"}
                            </span>
                          </td>
                          <td className="hidden px-4 py-3 text-slate-600 sm:table-cell">
                            /pages/{page.handle}
                          </td>
                          <td className="hidden px-4 py-3 text-slate-600 sm:table-cell">
                            {pageDate(page.updatedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {editing && (
            <form
              id="page-form"
              onSubmit={save}
              className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]"
            >
              <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <label>
                  <span className={fieldLabel}>Title</span>
                  <input
                    className={fieldClass}
                    value={form.title}
                    onChange={(e) => set("title")(e.target.value)}
                    placeholder="e.g. Contact, FAQs, About us"
                    required
                    maxLength={255}
                  />
                </label>
                <div>
                  <span className={fieldLabel}>Content</span>
                  <RichTextEditor
                    id="page-body"
                    value={form.body}
                    onChange={set("body")}
                    placeholder="Write your page..."
                  />
                </div>

                <div className="grid gap-3 rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Search engine listing</h2>
                    <button
                      type="button"
                      onClick={() => setSeoOpen((o) => !o)}
                      aria-label="Edit search engine listing"
                      aria-expanded={seoOpen}
                      className="rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100"
                    >
                      &#9998;
                    </button>
                  </div>
                  {!seoOpen && (
                    <p className="text-sm text-slate-600">
                      {form.title || form.seo_title ? (
                        <>
                          {form.seo_title || form.title} -{" "}
                          <span className="text-violet-600">/pages/{form.handle || "..."}</span>
                        </>
                      ) : (
                        "Add a title and description to see how this page might appear in a search engine listing"
                      )}
                    </p>
                  )}
                  {seoOpen && (
                    <>
                      <label>
                        <span className={fieldLabel}>Page title</span>
                        <input
                          className={fieldClass}
                          value={form.seo_title}
                          onChange={(e) => set("seo_title")(e.target.value)}
                          placeholder="Uses the page title when empty"
                          maxLength={255}
                        />
                      </label>
                      <label>
                        <span className={fieldLabel}>Meta description</span>
                        <textarea
                          className={fieldClass}
                          rows={3}
                          maxLength={1000}
                          value={form.seo_description}
                          onChange={(e) => set("seo_description")(e.target.value)}
                        />
                      </label>
                      <label>
                        <span className={fieldLabel}>URL handle (slug)</span>
                        <input
                          className={fieldClass}
                          value={form.handle}
                          onChange={(e) => set("handle")(e.target.value)}
                          placeholder="Made from the title when empty"
                          maxLength={255}
                        />
                        <span className="mt-1 block text-xs text-slate-600">
                          Address on your store: /pages/{form.handle || "..."}
                        </span>
                      </label>
                    </>
                  )}
                </div>
              </section>

              <aside className="grid content-start gap-4">
                <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-sm font-semibold">Visibility</h2>
                  {[
                    ["visible", "Visible"],
                    ["hidden", "Hidden"],
                  ].map(([value, label]) => (
                    <label key={value} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="page-status"
                        checked={form.status === value}
                        onChange={() => set("status")(value)}
                        className="h-4 w-4 accent-orange-600"
                      />
                      {label}
                    </label>
                  ))}
                </section>

                <section className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-sm font-semibold">Template</h2>
                  <TemplatePicker
                    templates={templates}
                    value={form.template}
                    onChange={set("template")}
                  />
                  <p className="text-xs text-slate-600">
                    Each template is a file in the code editor (templates/page.&lt;name&gt;.liquid)
                    and a page in the theme editor.
                  </p>
                </section>

                {editing.id && (
                  <section className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    {editing.status === "visible" && (
                      <a
                        href={editing.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-center text-sm font-medium text-violet-600 hover:underline"
                      >
                        View on store
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={remove}
                      disabled={busy}
                      className="text-sm font-medium text-red-600 hover:underline disabled:opacity-50"
                    >
                      Delete page
                    </button>
                  </section>
                )}
              </aside>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
