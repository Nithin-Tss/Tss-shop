import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Link, useNavigate } from "react-router-dom";
import {
  ChevronLeft,
  Code,
  ExternalLink,
  Undo,
  Redo,
  Check,
  Save,
  Menu,
  MoreHorizontal,
  X,
  Plus,
  ArrowLeft,
  Copy,
  Trash2,
  MousePointer,
  Monitor,
  Smartphone,
  RotateCw,
  Image as ImageIcon,
  Sliders,
  LayoutGrid,
  Layers,
  AlignLeft,
  LayoutTemplate,
  Tag,
  ShoppingBag,
  AlertTriangle,
  ChevronRight,
} from "lucide-react";

import { AiPageBuilderButton } from "@/components/AiPageBuilder";
import { AssistantButton, AssistantPanel } from "@/components/AssistantPanel";

import { getEditingThemeId, setEditingThemeId, hasChosenTheme } from "@/lib/editingTheme";

import { API_URL, apiRequest, openStorefront } from "@/lib/api";

import { useSession } from "@/lib/auth";

import {
  getThemeSchema,
  getThemeSettings,
  getThemeLibrary,
  patchThemeSettings,
  getThemeCustomizer,
  saveThemeCustomizer,
  previewTheme,
  previewKeyOf,
  getSyncedSections,
  postSyncTiming,
  subscribeThemeEvents,
  SYNC_CLIENT,
  listBlogPosts,
  listStorePages,
  createPageTemplate,
  deleteThemePath,
} from "@/lib/themeApi";

import { announceThemeChange, onThemeChange } from "@/lib/themeSync";

import {
  iconButton,
  tbButton,
  tbPrimary,
  tbSegment,
  tbSelect,
  tbGroup,
  tbGroupItem,
  tbPageSelect,
  defaultsOf,
  DropLine,
  DragHandle,
  parseBlockRef,
  StyleMenu,
  pickStyles,
} from "./AdminCustomizeShared";
import {
  FontsContext,
  StorePagesContext,
  BlogPostsContext,
  UploadsContext,
  ThemeLinkContext,
  ThemeLink,
  GroupedFields,
  SectionBlocks,
  SearchPicker,
  GroupChildren,
  CardChildren,
  EyeIcon,
  GroupHeading,
  LayoutRows,
  CenteredMessage,
} from "./AdminCustomizeFields";

const PAGE_LABELS = {
  index: "Home page",
  product: "Product page",
  collection: "Collection page",
  blog: "Blog page",
  article: "Article page",
  page: "Page",
  checkout: "Checkout",
  cart: "Cart page",
  wishlist: "Wishlist page",
};

export function getTemplateFileForPage(page, customerPage) {
  if (customerPage) return `templates/${customerPage}.liquid`;
  if (!page || page === "index") return "templates/index.liquid";
  // The checkout is the same in every theme; its markup lives in the main-checkout section
  if (page === "checkout") return "sections/main-checkout.liquid";
  // The cart is not a template: it is drawn by the cart snippet
  if (page === "cart") return "snippets/cart.liquid";
  // The wishlist page is drawn by the wishlist snippet too
  if (page === "wishlist") return "snippets/wishlist.liquid";
  return `templates/${page}.liquid`;
}

// Blocks that are drawn by a snippet of their own: right-click Edit code opens that snippet
const BLOCK_SNIPPETS = { cart: "snippets/cart.liquid", wishlist: "snippets/wishlist.liquid" };

// The code file behind a section, or one of its blocks, in the preview
export function getCodeFileFor(section, blockIndex, page) {
  const blockType = Number.isInteger(blockIndex) ? section?.blocks?.[blockIndex]?.type : null;
  if (blockType && BLOCK_SNIPPETS[blockType]) return BLOCK_SNIPPETS[blockType];
  // A custom section has no file of its own: it lives in the page template
  if (section?.type === "custom") return getTemplateFileForPage(page);
  return `sections/${section.type}.liquid`;
}

// Alternate page templates are "page.<name>" (templates/page.<name>.liquid), edited like Page
const PAGE_TEMPLATE_KEY = /^page\.[a-z0-9]+(-[a-z0-9]+)*$/;
const isPageKey = (key) => key in PAGE_LABELS || PAGE_TEMPLATE_KEY.test(key || "");

// A block / part index from the address (?block=2), or null when absent or not a number
const indexParam = (value) => (/^\d+$/.test(value || "") ? Number(value) : null);
const basePage = (key) => String(key || "").split(".")[0];
const pageLabel = (key) =>
  PAGE_LABELS[key] ||
  (PAGE_TEMPLATE_KEY.test(key || "")
    ? `Page: ${key
        .slice(5)
        .replace(/-/g, " ")
        .replace(/^./, (c) => c.toUpperCase())}`
    : key);

// Each page's own main section: selected when a store link opens that page in the preview
const MAIN_SECTION = {
  product: "main-product",
  collection: "main-collection",
  blog: "main-blog",
  article: "main-article",
  page: "main-page",
  checkout: "main-checkout",
  cart: "main-cart",
};

const NEW_TEMPLATE = "__new_template__";
// The login page has no sections: it is the code file templates/login.liquid, shared by every theme
const LOGIN_PAGE = "__login_page__";
const REGISTER_PAGE = "__register_page__";
// The signed-in account page (templates/account.liquid), previewed with sample customer data
const ACCOUNT_PAGE = "__account_page__";

// Runs inside the preview (as a script added to its HTML, so it must not use anything from this module).
// The preview is the store owner's page in a sandboxed frame: it can't keep a shopper signed in (no store
// cookie, and it is re-rendered on every reload). So signing in, creating an account and the account's own
// forms are not performed here, and they don't open the real store in another tab either: the editor stays
// on the page being edited and a short notice says that signing in works on the live store.
// Sign in and create account are the exception: they are sent to the store as JSON and the result is shown in the notice.
// Edit mode stops these clicks before they get here (see the preview script in themes/views.py), as does a
// link the editor shows here itself (Login, Register, Account); a submit is caught first, before the theme's
// own form script (which would show "Please wait..." for good), and left alone in Edit mode.
// `storeBase` is kept for callers; it is no longer opened.
export function openAccountActionsInStore(win) {
  function isAccountUrl(href) {
    try {
      var path = new URL(href, win.document.baseURI).pathname;
      return /^(?:\/s\/[^/]+)?\/account(\/.*)?$/.test(path);
    } catch {
      return false;
    }
  }
  var timer;
  function notice(text, isError) {
    var doc = win.document;
    var el = doc.getElementById("tss-account-notice");
    if (!el) {
      el = doc.createElement("div");
      el.id = "tss-account-notice";
      el.setAttribute("role", "status");
      el.style.cssText =
        "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;" +
        "background:#111827;color:#FFFFFF;font:500 13px/1.4 system-ui,sans-serif;padding:10px 16px;" +
        "border-radius:10px;box-shadow:0 4px 16px rgba(24,24,27,.25);max-width:90%;text-align:center";
      doc.body.appendChild(el);
    }
    el.textContent =
      text ||
      "Signing in and creating an account work on the live store, not in the editor preview.";
    el.style.background = isError ? "#B08D57" : "#111827";
    el.style.display = "block";
    win.clearTimeout(timer);
    timer = win.setTimeout(
      function () {
        el.style.display = "none";
      },
      isError || text ? 6000 : 3500
    );
  }
  // Sign in / create account really run against the store (the same server code as the live page), but the
  // preview itself can't keep the shopper signed in, so the outcome is shown here instead of navigating.
  function isAuthForm(action) {
    try {
      return /^(?:\/s\/[^/]+)?\/account\/(login|register)\/?$/.test(
        new URL(action, win.document.baseURI).pathname
      );
    } catch {
      return false;
    }
  }
  function sendAuthForm(form) {
    if (form.dataset.tssSending) return;
    var button = form.querySelector("[data-auth-submit], [type=submit]");
    var label = button && button.textContent;
    form.dataset.tssSending = "1";
    if (button) button.disabled = true;
    var register = /\/register\/?$/.test(new URL(form.action, win.document.baseURI).pathname);
    win
      .fetch(form.action, {
        method: "POST",
        body: new win.FormData(form),
        headers: { Accept: "application/json" },
        credentials: "omit",
      })
      .then(function (res) {
        return res.json();
      })
      .then(function (data) {
        if (data && data.ok) {
          // Go where the live store would: the account page (or the page the shopper came from), which the
          // editor opens with sample customer data so its code can be edited right there
          var path = "/account";
          try {
            var target = new URL(data.redirect, win.document.baseURI).pathname.replace(
              /^\/s\/[^/]+/,
              ""
            );
            path =
              (target.replace(/\/+$/, "") || "/account") +
              new URL(data.redirect, win.document.baseURI).search;
          } catch {
            /* keep the default path */
          }
          win.parent.postMessage({ source: "tss-preview", type: "navigate", path: path }, "*");
          notice(register ? "Account created." : "Signed in.");
        } else {
          notice((data && data.error) || "Something went wrong. Please try again.", true);
        }
      })
      .catch(function () {
        notice("Could not reach the store. Please try again.", true);
      })
      .then(function () {
        delete form.dataset.tssSending;
        delete form.dataset.sending;
        if (button) {
          button.disabled = false;
          if (label) button.textContent = label;
        }
      });
  }
  win.addEventListener("click", function (event) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    var link = event.target.closest && event.target.closest("a[href]");
    if (
      link &&
      (!link.target || link.target === "_self") &&
      isAccountUrl(link.getAttribute("href"))
    ) {
      event.preventDefault();
      if (
        /\/account\/logout\/?$/.test(
          new URL(link.getAttribute("href"), win.document.baseURI).pathname
        )
      ) {
        // Signing out lands on the login page, as on the live store
        win.parent.postMessage(
          { source: "tss-preview", type: "navigate", path: "/account/login" },
          "*"
        );
        return;
      }
      notice();
    }
  });
  win.addEventListener(
    "submit",
    function (event) {
      if (win.document.documentElement.classList.contains("tss-edit")) return;
      var action = event.target.getAttribute("action") || win.location.href;
      if (!isAccountUrl(action)) return;
      event.preventDefault();
      event.stopPropagation();
      if (
        isAuthForm(action) &&
        win.fetch &&
        win.FormData &&
        event.target.checkValidity !== undefined
      ) {
        // Same checks the theme's own form script makes, before anything is sent
        var form = event.target;
        var invalid = false;
        form.querySelectorAll("input:not([type=hidden])").forEach(function (input) {
          if (input.required && (input.type === "checkbox" ? !input.checked : !input.value.trim()))
            invalid = true;
        });
        if (invalid) return notice("Please fill in all required fields.", true);
        sendAuthForm(form);
        return;
      }
      notice();
    },
    true
  );
}

// The preview's HTML with openAccountActionsInStore running in it
export function withAccountActionsInStore(html) {
  const script = `<script>(${openAccountActionsInStore})(window);</script>`;
  const index = html.toLowerCase().lastIndexOf("</body>");
  return index < 0 ? html + script : html.slice(0, index) + script + html.slice(index);
}

const newSectionId = (type) => `${type}-${Math.random().toString(36).slice(2, 6)}`;

const MAX_SECTIONS = 25;

// Synced sections (the header and the footer): their options live in the schema of
// sections/<name>.liquid, and a change here is written into that file (and the other way
// round). Which ones a theme has comes from the server; their values are kept in
// data.sections[name] as { type: name, settings, blocks }. They are on every page.
const isSynced = (d, id) => Boolean(id && d?.sections?.[id]);

const syncedNames = (d) => Object.keys(d?.sections || {});

// The section `id` of a page, or a synced section
function sectionIn(d, page, id) {
  return isSynced(d, id) ? d.sections[id] : d.templates[page]?.sections[id];
}

const syncedJson = (d, name) => JSON.stringify(d?.sections?.[name] ?? null);

// A page's sections as its synced template file lists them (id, type, hidden, in order)
function templateLines(template) {
  return JSON.stringify(
    (template?.order || []).map((id) => [
      id,
      template.sections[id]?.type,
      Boolean(template.sections[id]?.hidden),
    ])
  );
}

// What the server stores for a synced section: its settings and blocks
function syncedForSave(section) {
  return { settings: section.settings, blocks: section.blocks };
}

const SECTION_ICONS = {
  hero: ImageIcon,
  slideshow: Sliders,
  "product-grid": LayoutGrid,
  "product-carousel": Layers,
  "rich-text": AlignLeft,
  custom: LayoutTemplate,
  "main-product": Tag,
  "main-collection": ShoppingBag,
};

export default function AdminCustomizePage() {
  const session = useSession();
  const navigate = useNavigate();

  const store = session?.stores?.find((s) => s.storeId === session.storeId);

  // "Edit code" opens a new tab, which shares this tab's HTTP cache: fetch the editor
  // route and the Monaco bundle while the browser is idle so that tab starts warm.
  useEffect(() => {
    const warm = () => {
      import("@/pages/EditorDemo");
      import("@/lib/monacoSetup");
    };
    const id = window.setTimeout(warm, 1500);
    return () => window.clearTimeout(id);
  }, []);

  const [schema, setSchema] = useState(null);

  const [data, setData] = useState(null);

  const [customizer, setCustomizer] = useState({});

  const [collections, setCollections] = useState([]);

  // ?page=product&product=<id>&article=<handle>&section=<id>: what was open, so a refresh shows it again
  const [startParams] = useState(() => new URLSearchParams(window.location.search));

  // Which theme this session edits must be explicit before any settings are loaded or saved —
  // otherwise a generic "Customize" link (no ?theme=, no prior choice this tab) would silently
  // land on the published theme while a draft exists, and edits meant for the draft would land
  // on the live store instead.
  const [themeGateReady, setThemeGateReady] = useState(() => {
    const themeFromUrl = startParams.get("theme");
    if (themeFromUrl) {
      setEditingThemeId(themeFromUrl);
      return true;
    }
    return hasChosenTheme();
  });

  useEffect(() => {
    if (themeGateReady) return undefined;
    let cancelled = false;
    getThemeLibrary()
      .then((lib) => {
        if (cancelled) return;
        const themes = lib?.themes || [];
        // Only one theme exists (the published one): there's nothing to be ambiguous about.
        if (themes.length <= 1) {
          setEditingThemeId("");
          setThemeGateReady(true);
        } else {
          // A draft exists alongside the published theme and nothing says which one this is:
          // send the admin to pick explicitly instead of guessing.
          navigate("/admin/online-store", { replace: true });
        }
      })
      .catch(() => {
        // Can't tell whether a draft exists; don't silently risk editing the live theme.
        if (!cancelled) navigate("/admin/online-store", { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [themeGateReady, navigate]);

  const [sampleProductId, setSampleProductId] = useState(() => startParams.get("product"));

  // Published blog posts, and the one the Article page preview shows (its handle)
  const [blogPosts, setBlogPosts] = useState([]);

  const [sampleArticle, setSampleArticle] = useState(() => startParams.get("article") || "");

  // The collection (handle or id) the Collection page preview shows; empty = all products
  const [sampleCollection, setSampleCollection] = useState(
    () => startParams.get("collection") || ""
  );

  const [sampleQuery, setSampleQuery] = useState(() => startParams.get("q") || "");
  // Wishlist page only: show sample products while the list is empty (preview only, off by default)
  const [wishlistSamples, setWishlistSamples] = useState(false);

  // Visible store pages (About us, ...), and the one the Page preview shows (its handle)
  const [storePages, setStorePages] = useState([]);

  const [samplePage, setSamplePage] = useState(() => startParams.get("handle") || "");
  // "login" / "register": the preview shows that customer page (templates/login.liquid) instead of the page being edited
  const [customerPage, setCustomerPage] = useState(() =>
    ["login", "register", "account"].includes(startParams.get("customer"))
      ? startParams.get("customer")
      : ""
  );
  // The customer who just signed in or registered in the preview: the account page shows their details
  const [customerToken, setCustomerToken] = useState(() => startParams.get("ct") || "");

  const [products, setProducts] = useState([]);

  // Why products or collections couldn't be loaded: {products?, collections?}
  const [catalogErrors, setCatalogErrors] = useState({});

  const [page, setPage] = useState(() =>
    isPageKey(startParams.get("page")) ? startParams.get("page") : "index"
  );

  const [selected, setSelected] = useState(() => startParams.get("section"));

  // Pages left by following a store link in the preview ({page, selected, product, article}), for "Back"
  const [backStack, setBackStack] = useState([]);

  // Right-click menu over the preview: where it opens, and the theme file it edits
  const [contextMenu, setContextMenu] = useState(null);

  const [status, setStatus] = useState("loading");

  const [error, setError] = useState("");

  const [notice, setNotice] = useState("");

  // Autosave: "saved", "pending", "saving", "error" (will retry) or "invalid" (server refused the data)
  const [saveState, setSaveState] = useState("saved");

  const [saveError, setSaveError] = useState("");

  const dirty = saveState !== "saved";

  const saveStateRef = useRef("saved");

  // Which group of the Theme settings panel opens first (Header, Footer, ...)
  // The Theme settings group to open (null: all closed); header/footer rows open their own group
  const [themeGroup, setThemeGroup] = useState(null);

  // A card element (image, title, price, ...) clicked in the preview: the theme's card settings open for it
  const [cardPick, setCardPick] = useState(null);

  // Copy styles: what was copied ({ kind, type, name, values }). Several sections / blocks picked with Shift + click:
  // { kind: "section" | "block", page, section, keys } (it only counts on the page and section it was picked on)
  const [styleClip, setStyleClip] = useState(null);

  const [multi, setMulti] = useState({ kind: "", page: "", section: "", keys: [] });

  const [previewKey, setPreviewKey] = useState(0);

  const [previewHtml, setPreviewHtml] = useState("");

  const [previewError, setPreviewError] = useState("");

  // Add-section box
  const [adding, setAdding] = useState(false);

  const [newName, setNewName] = useState("");

  // Inline rename in the sections panel
  const [renaming, setRenaming] = useState(null);

  const [renameValue, setRenameValue] = useState("");

  // Which section's "..." menu is open
  const [rowMenu, setRowMenu] = useState(null);

  useEffect(() => {
    if (!rowMenu) return undefined;

    const onPointer = (e) => {
      if (!e.target.closest("[data-row-menu]") && !e.target.closest('[aria-haspopup="menu"]'))
        setRowMenu(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setRowMenu(null);
      }
    };

    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey, true);

    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [rowMenu]);

  // Pointer drag (mouse and touch): what is moving, and where it would land
  const [drag, setDrag] = useState(null);

  const [dropTarget, setDropTarget] = useState(null);

  const iframeRef = useRef(null);

  // One side panel with two views: the sections list, and the editor of the selected item
  // Below lg the panel overlays the preview, so start it closed there
  const [panelOpen, setPanelOpen] = useState(
    () => window.matchMedia("(min-width: 1024px)").matches
  );

  // Preview size: "desktop" (full width) or "mobile" (phone width)
  const [device, setDevice] = useState("desktop");

  // Edit mode (Home preview): Off = the preview behaves like the real store; On = clicks select sections.
  // Kept while the customizer stays open.
  // (Coming back from "Edit product", the address says whether it was on: ?edit=1)
  const [editMode, setEditMode] = useState(() => startParams.get("edit") === "1");

  const editModeRef = useRef(false);

  // "Edit product" opened a product tab: when this tab gets focus again, redraw the preview
  const productTabOpenRef = useRef(false);

  // A selection that came from a click in the preview (no need to scroll the preview to it)
  const fromPreviewRef = useRef(false);

  // The block to open once a section picked in the preview is selected
  // (Also the block and part from ?block= / ?part= when coming back from "Edit product")
  const pendingBlockRef = useRef(indexParam(startParams.get("block")));

  const editScrollRef = useRef(null);

  const lastShownRef = useRef(null);

  // The block (index in the selected section) whose settings are open, if any
  const [selectedBlock, setSelectedBlock] = useState(null);

  // A part of the open Product card block (index in its children) whose settings are open, if any
  const [selectedChild, setSelectedChild] = useState(null);

  // The part picked in the preview along with its block: applied once the block is open
  const pendingChildRef = useRef(indexParam(startParams.get("part")));

  // The "+" under a card part in the preview: the new part goes after this part (index in the card's children)
  const [cardInsertAfter, setCardInsertAfter] = useState(null);

  const pendingInsertRef = useRef(null);

  // The product of the card clicked in the preview, for "Edit product" under the part's settings
  const [previewProduct, setPreviewProduct] = useState(null);

  const lastBlockRef = useRef(null);

  const blockScrollRef = useRef(null);

  const scrollRef = useRef(Math.max(0, Number(startParams.get("scroll")) || 0));

  const dataRef = useRef(null);

  const customizerRef = useRef({});

  const selectedRef = useRef(null);

  const selectedBlockRef = useRef(null);

  const selectedChildRef = useRef(null);

  const pageRef = useRef("index");

  const sampleProductRef = useRef(null);

  const sampleArticleRef = useRef("");

  const sampleCollectionRef = useRef("");

  const sampleQueryRef = useRef("");
  const wishlistSamplesRef = useRef(false);

  const samplePageRef = useRef("");

  const customerPageRef = useRef("");
  const customerTokenRef = useRef("");

  // The real store of the store being edited (account actions in the preview open it in a new tab)
  const storeBaseRef = useRef("");

  // Keep the "latest value" refs in step after each commit (event handlers and timers read them)
  useLayoutEffect(() => {
    saveStateRef.current = saveState;
    editModeRef.current = editMode;
    dataRef.current = data;
    customizerRef.current = customizer;
    selectedRef.current = selected;
    selectedBlockRef.current = selectedBlock;
    selectedChildRef.current = selectedChild;
    pageRef.current = page;
    sampleProductRef.current = sampleProductId;
    sampleArticleRef.current = sampleArticle;
    sampleCollectionRef.current = sampleCollection;
    sampleQueryRef.current = sampleQuery;
    wishlistSamplesRef.current = wishlistSamples;
    samplePageRef.current = samplePage;
    customerPageRef.current = customerPage;
    customerTokenRef.current = customerToken;
    storeBaseRef.current = store?.storeSlug ? `${API_URL}/s/${store.storeSlug}` : "";
  });

  // Pages written in Pages; the preview keeps its page while that page is still visible
  const loadStorePages = useCallback(
    () =>
      listStorePages()
        .then((all) => {
          const visible = all.filter((p) => p.status === "visible");
          setStorePages(visible);
          setSamplePage((current) =>
            visible.some((p) => p.handle === current) ? current : visible[0]?.handle || ""
          );
        })
        .catch(() => setStorePages([])),
    []
  );

  // The lists below load once the editor is ready, so they don't compete with the four calls it opens on
  useEffect(() => {
    if (status === "ready") loadStorePages();
  }, [status, loadStorePages]);

  // Posts written in Blog posts; the article preview keeps its post while that post is still published
  const loadBlogPosts = useCallback(
    () =>
      listBlogPosts()
        .then((all) => {
          const published = all.filter((p) => p.status === "published");
          setBlogPosts(published);
          setSampleArticle((current) =>
            published.some((p) => p.handle === current) ? current : published[0]?.handle || ""
          );
        })
        .catch(() => setBlogPosts([])),
    []
  );

  useEffect(() => {
    if (status === "ready") loadBlogPosts();
  }, [status, loadBlogPosts]);

  // What the server last saved, to send only the changes
  const lastSavedRef = useRef(null);

  const saveRef = useRef({
    timer: 0,
    saving: false,
    again: false,
    retryDelay: 2000,
    uploads: 0,
    external: false, // the code editor saved while this was saving: load its change afterwards
  });

  // Several code editor saves in a row each load the settings: only the newest reply is used
  const externalSeqRef = useRef(0);

  // Undo / redo: snapshots of the (immutable) theme data
  const historyRef = useRef({ past: [], future: [], lastKey: null, lastTime: 0 });
  const sessionStartRef = useRef(null);

  const [, setHistoryTick] = useState(0);

  // Live preview: what the open preview shows, so only changed sections are re-rendered and patched in
  const syncRef = useRef({
    ready: false,
    queue: [],
    rendered: null,
    inflight: {},
    again: {},
    frame: 0,
    fullTimer: 0,
    gen: 0,
    images: {},
  });

  const engineRef = useRef({});

  // Synced sections: per section, the file version this editor last saw (to detect someone
  // else's change) and when its last change was made; preview updates waiting for the
  // preview's "patched" reply (timing); and whether the next save should go out quickly
  // templates: synced page templates by name, e.g. { index: "index" } (templates/index.liquid lists the Home page's sections)
  const syncedRef = useRef({
    sections: {},
    templates: {},
    quickSave: false,
    token: 0,
    waiting: {},
  });

  const templateNameOf = (pageName) =>
    Object.keys(syncedRef.current.templates).find(
      (name) => syncedRef.current.templates[name] === pageName
    );

  function syncedState(name) {
    const all = syncedRef.current.sections;
    all[name] = all[name] || { version: null, changedAt: 0, kind: "", savedChangeAt: 0 };
    return all[name];
  }

  useEffect(() => {
    if (!themeGateReady) return;
    Promise.all([
      getThemeSchema(),
      getThemeSettings(),
      getThemeCustomizer(),
      getSyncedSections().catch(() => ({})),
    ])
      .then(([schemaData, settingsData, customizerData, synced]) => {
        // A synced section's options come from its file's schema; its values from its saved JSON.
        // Only the sections this theme has a file for are edited (and saved) here.
        const sections = {};
        schemaData = { ...schemaData, sections: { ...schemaData.sections } };
        for (const [name, info] of Object.entries(synced || {})) {
          if (info.kind === "template") {
            syncedRef.current.templates[name] = info.page;
            syncedState(name).version = info.version;
            continue;
          }
          schemaData.sections[name] = info.spec;
          sections[name] = { type: name, ...info.values };
          syncedState(name).version = info.version;
        }
        settingsData = { ...settingsData };
        // The cart and wishlist pages are drawn by snippets: they have no saved template, only an empty one
        // here, so the editor can open straight on them (?page=wishlist)
        for (const key of ["cart", "wishlist"]) {
          if (!settingsData.templates?.[key]) {
            settingsData.templates = {
              ...settingsData.templates,
              [key]: { order: [], sections: {} },
            };
          }
        }
        if (Object.keys(sections).length) settingsData.sections = sections;
        else delete settingsData.sections;
        lastSavedRef.current = { data: settingsData, customizer: customizerData };
        setSchema(schemaData);
        setData(settingsData);
        setCustomizer(customizerData);
        // A section from the address that this page no longer has: show the sections list
        setSelected((current) =>
          current === "theme" || settingsData.templates[pageRef.current]?.sections[current]
            ? current
            : null
        );
        setStatus("ready");
      })
      .catch((e) => {
        setError(e.message);
        setStatus("error");
      });
  }, [themeGateReady]);

  // Products and collections only fill the pickers, so they load after the editor opens
  // instead of holding it up (the product list is the largest response).
  useEffect(() => {
    if (status !== "ready") return;
    // A failed load leaves the picker empty: keep why, so it says so instead of "Add products first"
    apiRequest("/api/v1/catalog/collections/")
      .then(setCollections)
      .catch((e) => {
        setCollections([]);
        setCatalogErrors((errors) => ({ ...errors, collections: catalogError(e, "collections") }));
      });
    apiRequest("/api/v1/catalog/products/")
      .then((productData) => {
        setProducts(productData);
        // The product from the address (a refresh) while it still exists, else the first active one
        setSampleProductId((current) =>
          current && productData.some((p) => p.id === current)
            ? current
            : productData.find((p) => p.status === "active")?.id || null
        );
      })
      .catch((e) => {
        setProducts([]);
        setCatalogErrors((errors) => ({ ...errors, products: catalogError(e, "products") }));
      });
  }, [status]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    if (!dirty) return undefined;

    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", onBeforeUnload);

    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // The "Saved" message fades after a few seconds
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const previewUrl = useMemo(() => {
    if (!store?.storeSlug) return "";

    const base = `${API_URL}/s/${store.storeSlug}`;

    if (page === "product") {
      return sampleProductId ? `${base}/products/${sampleProductId}` : "";
    }

    if (page === "collection") {
      const collUrl = `${base}/collections/${sampleCollection || "all"}`;
      return sampleQuery ? `${collUrl}?q=${encodeURIComponent(sampleQuery)}` : collUrl;
    }

    if (page === "blog") return `${base}/blog`;

    if (page === "article") return sampleArticle ? `${base}/blog/${sampleArticle}` : "";

    if (basePage(page) === "page") return samplePage ? `${base}/pages/${samplePage}` : "";

    return `${base}/`;
  }, [store, page, sampleProductId, sampleArticle, sampleCollection, sampleQuery, samplePage]);

  // ---------------- Live preview (the page being edited) ----------------
  // The preview is rendered once; afterwards only the sections that changed are rendered
  // and swapped into the open page by message. Hide/delete/reorder happen inside the page.

  // Which page the preview renders (and, for the product page, which product)
  function previewTarget() {
    return {
      page: pageRef.current,
      product: pageRef.current === "product" ? sampleProductRef.current || "" : "",
      article: pageRef.current === "article" ? sampleArticleRef.current : "",
      collection: pageRef.current === "collection" ? sampleCollectionRef.current : "",
      q: pageRef.current === "collection" ? sampleQueryRef.current || "" : "",
      handle: basePage(pageRef.current) === "page" ? samplePageRef.current : "",
      customer: customerPageRef.current,
      customerToken: customerTokenRef.current,
      wishlistSamples: pageRef.current === "wishlist" && wishlistSamplesRef.current,
    };
  }

  function visibleOrder(d) {
    const t = d.templates[pageRef.current];
    return t.order.filter((id) => !t.sections[id]?.hidden);
  }

  function snapshotOf(d) {
    const order = visibleOrder(d);
    const t = d.templates[pageRef.current];
    return {
      settings: JSON.stringify(d.settings),
      synced: Object.fromEntries(syncedNames(d).map((name) => [name, syncedJson(d, name)])),
      order,
      sections: Object.fromEntries(order.map((id) => [id, JSON.stringify(t.sections[id])])),
    };
  }

  function postToPreview(message) {
    const sync = syncRef.current;
    const win = iframeRef.current?.contentWindow;
    if (!sync.ready || !win) {
      sync.queue.push(message);
      return;
    }
    win.postMessage({ source: "tss-editor", ...message }, "*");
  }

  function renderFull() {
    const sync = syncRef.current;
    clearTimeout(sync.fullTimer);
    const d = dataRef.current;
    if (!d) return;
    // Another page was picked: nothing on screen can be patched until it is rendered
    if (sync.page !== pageRef.current) {
      sync.page = pageRef.current;
      sync.rendered = null;
    }
    const gen = ++sync.gen;
    previewTheme(d, {
      scroll: scrollRef.current,
      selected: selectedRef.current || "",
      ...previewTarget(),
    })
      .then((res) => {
        if (gen !== sync.gen) return;
        sync.rendered = snapshotOf(d);
        sync.ready = false;
        sync.queue = [];
        sync.inflight = {};
        sync.again = {};
        setPreviewHtml(withAccountActionsInStore(res.html));
        setPreviewError("");
      })
      .catch((e) => setPreviewError(e.message));
  }

  // A synced section (header, footer): only it is rendered (one quick request) and swapped in
  function requestSynced(name) {
    const sync = syncRef.current;
    if (sync.inflight[name]) {
      sync.again[name] = true;
      return;
    }
    const d = dataRef.current;
    const requested = syncedJson(d, name);
    const gen = sync.gen;
    const state = syncedState(name);
    const meta = syncedRef.current;
    // Timed from the change to the preview's "patched" reply
    let token = "";
    if (state.changedAt) {
      token = String(++meta.token);
      meta.waiting[token] = {
        at: state.changedAt,
        kind: state.kind || `${name}: sidebar -> preview`,
        clock: state.clock,
      };
      state.changedAt = 0;
      state.kind = "";
    }
    sync.inflight[name] = true;

    previewTheme(d, { section: name, ...previewTarget() })
      .then((res) => {
        if (gen !== sync.gen || !sync.rendered) return;
        postToPreview({ type: "patch", id: name, html: res.html, index: Infinity, token });
        sync.rendered.synced = { ...sync.rendered.synced, [name]: requested };
        setPreviewError("");
      })
      .catch((e) => setPreviewError(e.message))
      .finally(() => {
        if (gen !== sync.gen) return;
        sync.inflight[name] = false;
        sync.again[name] = false;
        engineRef.current.scheduleSync();
      });
  }

  function requestSection(id) {
    if (isSynced(dataRef.current, id)) {
      requestSynced(id);
      return;
    }
    const sync = syncRef.current;
    if (sync.inflight[id]) {
      sync.again[id] = true;
      return;
    }
    const d = dataRef.current;
    const requested = JSON.stringify(d.templates[pageRef.current].sections[id]);
    const gen = sync.gen;
    sync.inflight[id] = true;

    previewTheme(d, { section: id, ...previewTarget() })
      .then((res) => {
        if (gen !== sync.gen || !sync.rendered) return;
        const order = visibleOrder(dataRef.current);
        const index = order.indexOf(id);
        if (index < 0) return;
        postToPreview({ type: "fonts", html: res.fonts });
        postToPreview({ type: "patch", id, html: res.html, index });
        sync.rendered.sections[id] = requested;
        if (!sync.rendered.order.includes(id)) {
          sync.rendered.order = order.filter((x) => x === id || sync.rendered.order.includes(x));
        }
        setPreviewError("");
      })
      .catch((e) => setPreviewError(e.message))
      .finally(() => {
        if (gen !== sync.gen) return;
        sync.inflight[id] = false;
        sync.again[id] = false;
        engineRef.current.scheduleSync();
      });
  }

  function syncPreview() {
    const sync = syncRef.current;
    sync.frame = 0;
    const d = dataRef.current;
    const before = sync.rendered;
    if (!d || !before || sync.page !== pageRef.current || customerPageRef.current) return;

    // Edit mode off, a link opened another store page in the preview: show Home with the change
    if (sync.away) {
      sync.away = false;
      setPreviewKey((k) => k + 1);
      return;
    }

    const now = snapshotOf(d);

    // Theme-wide settings (fonts, colours) change the whole page: re-render it, briefly debounced
    if (now.settings !== before.settings) {
      clearTimeout(sync.fullTimer);
      sync.fullTimer = setTimeout(() => engineRef.current.renderFull(), 250);
      return;
    }

    // A synced section (header, footer) changed: just it is re-rendered and swapped in
    for (const name of Object.keys(now.synced)) {
      if (now.synced[name] !== before.synced?.[name]) requestSection(name);
    }

    // The default layout shows when there are no sections: switching to or from it needs a full render
    if (!now.order.length || !before.order.length) {
      if (now.order.length !== before.order.length) renderFull();
      return;
    }

    // A reorder or removal on a synced template's page is timed until the preview shows it
    const templateName = templateNameOf(pageRef.current);
    const takeToken = () => {
      const state = templateName && syncedState(templateName);
      if (!state?.changedAt) return "";
      // A mark left by a change that moved nothing (e.g. showing a hidden section) is not timed later
      if (state.clock === "perf" && performance.now() - state.changedAt > 5000) {
        state.changedAt = 0;
        return "";
      }
      const meta = syncedRef.current;
      const token = String(++meta.token);
      meta.waiting[token] = { at: state.changedAt, kind: state.kind, clock: state.clock };
      state.changedAt = 0;
      return token;
    };

    before.order
      .filter((id) => !now.order.includes(id))
      .forEach((id) => {
        postToPreview({ type: "remove", id, token: takeToken() });
        delete before.sections[id];
      });
    before.order = before.order.filter((id) => now.order.includes(id));

    now.order.forEach((id) => {
      if (before.sections[id] !== now.sections[id]) requestSection(id);
    });

    const existing = now.order.filter((id) => before.order.includes(id));
    if (existing.join("|") !== before.order.join("|")) {
      postToPreview({ type: "order", ids: existing, token: takeToken() });
      before.order = existing;
    }
  }

  // At most one preview update per animation frame
  function scheduleSync() {
    const sync = syncRef.current;
    if (!sync.frame) sync.frame = requestAnimationFrame(syncPreview);
  }

  // A picked image shows in the preview straight away, before its upload finishes
  function registerPendingImage(url, dataUrl) {
    syncRef.current.images[url] = dataUrl;
    postToPreview({ type: "pending-image", url, dataUrl });
  }

  // ---------------- Autosave ----------------

  function diffForSave(before, after) {
    const changes = {};
    if (JSON.stringify(before.settings) !== JSON.stringify(after.settings))
      changes.settings = after.settings;
    // Synced sections are saved on their own path, which also writes them into sections/<name>.liquid
    for (const name of syncedNames(after)) {
      if (syncedJson(before, name) === syncedJson(after, name)) continue;
      const state = syncedState(name);
      changes.sections = { ...changes.sections, [name]: syncedForSave(after.sections[name]) };
      changes.section_versions = { ...changes.section_versions, [name]: state.version };
      changes.client = SYNC_CLIENT;
      changes.started_at = Math.min(
        changes.started_at || Infinity,
        state.savedChangeAt || Date.now()
      );
    }
    for (const name of Object.keys(after.templates)) {
      const a = before.templates[name] || { order: [], sections: {} };
      const b = after.templates[name];
      const sections = {};
      for (const id of Object.keys(b.sections)) {
        if (JSON.stringify(a.sections[id]) !== JSON.stringify(b.sections[id]))
          sections[id] = b.sections[id];
      }
      for (const id of Object.keys(a.sections)) {
        if (!(id in b.sections)) sections[id] = null;
      }
      if (a.order.join("|") !== b.order.join("|") || Object.keys(sections).length) {
        changes.templates = changes.templates || {};
        changes.templates[name] = {
          order: b.order,
          ...(Object.keys(sections).length ? { sections } : {}),
        };
        // A synced template (templates/index.liquid): its file follows, unless Edit code changed it meanwhile
        const templateName = templateNameOf(name);
        if (templateName && templateLines(a) !== templateLines(b)) {
          const state = syncedState(templateName);
          changes.section_versions = { ...changes.section_versions, [templateName]: state.version };
          changes.client = SYNC_CLIENT;
          changes.started_at = Math.min(
            changes.started_at || Infinity,
            state.savedChangeAt || Date.now()
          );
        }
      }
    }
    return Object.keys(changes).length ? changes : null;
  }

  async function flushSave() {
    const state = saveRef.current;
    clearTimeout(state.timer);
    if (!lastSavedRef.current || !dataRef.current) return;
    if (state.saving) {
      state.again = true;
      return;
    }
    // Wait for image uploads, so a temporary local image is never saved
    if (state.uploads > 0) {
      state.timer = setTimeout(() => engineRef.current.flushSave(), 600);
      return;
    }

    const snapshot = dataRef.current;
    const customizerNow = customizerRef.current;
    const changes = diffForSave(lastSavedRef.current.data, snapshot);
    const customizerChanged =
      JSON.stringify(customizerNow) !== JSON.stringify(lastSavedRef.current.customizer);

    if (!changes && !customizerChanged) {
      setSaveState("saved");
      return;
    }

    state.saving = true;
    setSaveState("saving");

    try {
      const [saved] = await Promise.all([
        changes ? patchThemeSettings(changes) : null,
        customizerChanged ? saveThemeCustomizer(customizerNow) : null,
      ]);
      for (const [name, result] of Object.entries({
        ...(saved?.sections || {}),
        ...(saved?.templates || {}),
      })) {
        const state = syncedState(name);
        state.version = result.version;
        state.savedChangeAt = 0;
        // Someone changed the section's code meanwhile: this change won, and they are told where theirs is
        if (result.conflict) setNotice(result.conflict);
      }
      lastSavedRef.current = { data: snapshot, customizer: customizerNow };
      // Tell an open code editor tab: it shows these settings as JSON
      announceThemeChange("settings");
      state.retryDelay = 2000;
      setSaveError("");
      if (dataRef.current !== snapshot || customizerRef.current !== customizerNow || state.again) {
        state.again = false;
        setSaveState("pending");
      } else {
        setSaveState("saved");
      }
    } catch (e) {
      setSaveError(e.message);
      if (e.status === 400) {
        // The data itself was refused; retrying won't help. Edits stay; Undo is offered.
        setSaveState("invalid");
      } else {
        setSaveState("error");
      }
    } finally {
      state.saving = false;
      if (state.external) {
        state.external = false;
        engineRef.current.externalChange("settings");
      }
    }
  }

  function scheduleSave() {
    const state = saveRef.current;
    clearTimeout(state.timer);
    // Nothing differs from what is saved (e.g. the code editor's change was just loaded): nothing to
    // save, so don't show "unsaved" or warn on leaving
    const saved = lastSavedRef.current;
    if (
      !state.saving &&
      saved &&
      dataRef.current &&
      !diffForSave(saved.data, dataRef.current) &&
      JSON.stringify(customizerRef.current) === JSON.stringify(saved.customizer)
    ) {
      setSaveState("saved");
      return;
    }
    setSaveState((current) => (current === "saving" ? current : "pending"));
    // No timer: changes are saved only when Save is clicked
  }

  // The code editor (another tab) saved something: Liquid code re-renders the preview;
  // settings JSON is loaded here, unless there are unsaved edits that it would overwrite.
  // A blog post was saved or deleted (Blog posts page): reload the posts, then the preview.
  async function externalChange(kind) {
    // A synced section's file was saved in Edit code (another tab): only that section is updated
    if (kind.startsWith("section:")) {
      const name = kind.slice("section:".length);
      try {
        const info = (await getSyncedSections())?.[name];
        if (info && info.version !== syncedState(name).version) {
          sectionEvent({ section: name, source: "code", ...info, kind: info.kind });
        }
      } catch {
        // the live event (or the next reload) brings it
      }
      return;
    }
    if (kind === "posts") {
      await loadBlogPosts();
      setPreviewKey((k) => k + 1);
      return;
    }
    // A page was saved or deleted (Pages screen)
    if (kind === "pages") {
      await loadStorePages();
      await syncPageTemplates().catch(() => {});
      setPreviewKey((k) => k + 1);
      return;
    }
    if (kind !== "settings") {
      setPreviewKey((k) => k + 1);
      return;
    }
    const save = saveRef.current;
    // A save is on its way: its reply would be older than the code editor's change, so load that afterwards
    if (save.saving) {
      save.external = true;
      return;
    }
    const seq = ++externalSeqRef.current;
    try {
      const fresh = await getThemeSettings();
      // A newer change is being loaded (it wins), or a save started meanwhile (it loads this afterwards)
      if (seq !== externalSeqRef.current) return;
      if (save.saving) {
        save.external = true;
        return;
      }
      const base = lastSavedRef.current?.data;
      const local = dataRef.current;
      // Edits made here and not saved yet (not just a save that is scheduled) are kept on top
      const unsaved = Boolean(base && local && diffForSave(base, local));
      // Synced sections keep their own shape (and are updated by their own events)
      const withSynced = (d, synced) => {
        const out = { ...d };
        if (synced) out.sections = synced;
        else delete out.sections;
        return out;
      };
      const next = withSynced(unsaved ? rebaseEdits(base, local, fresh) : fresh, local?.sections);
      lastSavedRef.current = {
        data: withSynced(fresh, (base || local)?.sections),
        customizer: lastSavedRef.current?.customizer ?? customizerRef.current,
      };
      historyRef.current = { past: [], future: [], lastKey: null, lastTime: 0 };
      dataRef.current = next;
      setData(next);
      setHistoryTick((t) => t + 1);
      // A page template deleted in the code editor: back to Page
      if (!next.templates[pageRef.current]) setPage("page");
      const open = selectedRef.current;
      if (open && open !== "theme" && !next.templates[pageRef.current]?.sections[open]) {
        setSelected(null);
        setSelectedBlock(null);
      }
      setPreviewKey((k) => k + 1);
      setNotice(
        unsaved
          ? "Updated from the code editor. Your edits here that weren't saved yet are kept on top."
          : "Updated from the code editor."
      );
    } catch {
      // the next save or reload reports a problem
    }
  }

  // Synced sections that appeared after the customizer opened (e.g. a theme got sections/header.liquid):
  // they are added to the panel, the saved state and the undo history - nothing is saved back.
  function addSyncedSections(found) {
    const current = dataRef.current;
    const saved = lastSavedRef.current;
    const added = Object.entries(found || {}).filter(
      ([name, info]) => info?.spec && info?.values && !isSynced(current, name)
    );
    if (!current || !saved || !added.length) return [];
    const values = {};
    for (const [name, info] of added) {
      values[name] = { type: name, ...info.values };
      syncedState(name).version = info.version;
    }
    const withThem = (d) => ({ ...d, sections: { ...(d.sections || {}), ...values } });
    setSchema((sc) =>
      sc
        ? {
            ...sc,
            sections: {
              ...sc.sections,
              ...Object.fromEntries(added.map(([name, info]) => [name, info.spec])),
            },
          }
        : sc
    );
    // Undo/redo snapshots get them too, so going back never drops the section from the sidebar
    const history = historyRef.current;
    history.past = history.past.map(withThem);
    history.future = history.future.map(withThem);
    lastSavedRef.current = { ...saved, data: withThem(saved.data) };
    const next = withThem(current);
    dataRef.current = next;
    setData(next);
    return added.map(([name]) => name);
  }

  // The preview asked for a section this customizer doesn't know: if the server has it as a
  // synced section, add it and select it
  async function selectUnknownSection(id, block) {
    try {
      addSyncedSections(await getSyncedSections());
    } catch {
      return; // offline: the click does nothing, as before
    }
    if (!isSynced(dataRef.current, id) || !editModeRef.current) return;
    fromPreviewRef.current = true;
    pendingBlockRef.current =
      Number.isInteger(block) && dataRef.current.sections[id].blocks?.[block] ? block : null;
    setSelected(id);
  }

  // A synced section changed elsewhere (Edit code, a restore, or this editor in another tab):
  // its options and values are replaced here and its preview re-rendered - nothing is saved back.
  // Edit code saved a synced template (or it was restored): the page's sections follow its lines,
  // and the preview moves, adds or removes sections in place
  function templateEvent(event) {
    const name = event.section;
    const pageName = event.page;
    const current = dataRef.current;
    const saved = lastSavedRef.current;
    if (!event.template || !pageName || !current?.templates?.[pageName] || !saved) return;
    syncedRef.current.templates[name] = pageName;
    const state = syncedState(name);
    if (state.version !== null && event.version <= state.version && event.source !== "restore")
      return;
    state.version = event.version;
    const label = pageLabel(pageName);

    if (
      JSON.stringify(current.templates[pageName]) !== JSON.stringify(saved.data.templates[pageName])
    ) {
      setNotice(
        `The ${label.toLowerCase()}'s sections were changed in Edit code. Your change here is being saved on top; ` +
          "the code editor's version is in its History."
      );
      return;
    }
    if (JSON.stringify(event.template) === JSON.stringify(current.templates[pageName])) return;
    const withIt = (d) => ({ ...d, templates: { ...d.templates, [pageName]: event.template } });
    lastSavedRef.current = { ...saved, data: withIt(saved.data) };
    if (
      event.source !== "customizer" &&
      event.started_at &&
      Date.now() - event.started_at < 60000
    ) {
      state.changedAt = Number(event.started_at);
      state.kind = `${name}: code save -> preview`;
      state.clock = "epoch";
    }
    const next = withIt(current);
    dataRef.current = next;
    setData(next);
    const open = selectedRef.current;
    if (
      pageRef.current === pageName &&
      open &&
      open !== "theme" &&
      !isSynced(next, open) &&
      !event.template.sections[open]
    ) {
      setSelected(null);
      setSelectedBlock(null);
    }
    if (event.source === "code") setNotice(`${label} sections updated from Edit code.`);
    else if (event.source === "restore")
      setNotice(`An earlier ${label.toLowerCase()} version was restored.`);
  }

  function sectionEvent(event) {
    if (event.kind === "template") {
      templateEvent(event);
      return;
    }
    const name = event.section;
    const current = dataRef.current;
    const saved = lastSavedRef.current;
    if (!event.values || !saved) return;
    if (!isSynced(current, name)) {
      addSyncedSections({ [name]: event });
      return;
    }
    const state = syncedState(name);
    if (state.version !== null && event.version <= state.version && event.source !== "restore")
      return;
    state.version = event.version;
    const label = event.spec?.name || name;

    if (event.spec) {
      setSchema((s) => (s ? { ...s, sections: { ...s.sections, [name]: event.spec } } : s));
    }

    const incoming = { type: name, ...event.values };
    const unsaved = syncedJson(current, name) !== syncedJson(saved.data, name);
    if (unsaved) {
      // Both changed it: the edit here is saved on top (latest wins); theirs stays in the file's History
      setNotice(
        event.source === "customizer"
          ? `The ${label.toLowerCase()} was changed in another tab. Your change here is being saved on top of it.`
          : `The ${label.toLowerCase()}'s code was changed in Edit code. Your change here is being saved on top; the code editor's version is in its History.`
      );
      return;
    }

    if (JSON.stringify(incoming) === syncedJson(current, name)) return;
    const next = { ...current, sections: { ...current.sections, [name]: incoming } };
    lastSavedRef.current = {
      ...saved,
      data: { ...saved.data, sections: { ...(saved.data.sections || {}), [name]: incoming } },
    };
    // Timed until the preview shows it (from the moment Save was pressed in Edit code)
    if (
      event.source !== "customizer" &&
      event.started_at &&
      Date.now() - event.started_at < 60000
    ) {
      state.changedAt = Number(event.started_at);
      state.kind = `${name}: code save -> preview`;
      state.clock = "epoch";
    }
    dataRef.current = next;
    setData(next);
    if (
      selectedRef.current === name &&
      selectedBlockRef.current !== null &&
      !incoming.blocks?.[selectedBlockRef.current]
    ) {
      setSelectedBlock(null);
    }
    if (event.source === "code") setNotice(`${label} updated from Edit code.`);
    else if (event.source === "restore")
      setNotice(`An earlier ${label.toLowerCase()} version was restored.`);
  }

  useLayoutEffect(() => {
    engineRef.current = {
      renderFull,
      scheduleSync,
      flushSave,
      registerPendingImage,
      postToPreview,
      externalChange,
      sectionEvent,
      selectUnknownSection,
      addSyncedSections,
    };
  });

  useEffect(() => onThemeChange((kind) => engineRef.current.externalChange(kind)), []);

  // Live events from the server: a change to a synced section made in Edit code or another editor
  const hasSynced =
    syncedNames(data).length > 0 || Object.keys(syncedRef.current.templates).length > 0;

  // Coming back to this tab: pick up synced sections added meanwhile (their rows open their panels)
  useEffect(() => {
    if (status !== "ready") return undefined;
    const onFocus = () => {
      if (document.visibilityState !== "visible") return;
      // Back from the product tab: redraw the preview (same selection and scroll) to show its changes
      if (productTabOpenRef.current) {
        productTabOpenRef.current = false;
        engineRef.current.renderFull();
      }
      getSyncedSections()
        .then((found) => engineRef.current.addSyncedSections(found))
        .catch(() => {});
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [status]);
  useEffect(() => {
    if (status !== "ready" || !hasSynced) return undefined;
    return subscribeThemeEvents((event) => engineRef.current.sectionEvent(event));
  }, [status, hasSynced]);

  // ---------------- Changes and history ----------------

  // A synced section's change shows in the preview at once and is saved after a short pause (200 ms)
  const markSyncedChanges = useCallback((before, after) => {
    const synced = syncedRef.current;
    const mark = (name) => {
      const state = (synced.sections[name] ||= {
        version: null,
        changedAt: 0,
        kind: "",
        savedChangeAt: 0,
      });
      state.changedAt = performance.now();
      state.kind = `${name}: sidebar -> preview`;
      state.clock = "perf";
      state.savedChangeAt = Date.now();
      synced.quickSave = true;
    };
    for (const [name, pageName] of Object.entries(synced.templates)) {
      if (
        templateLines(before?.templates?.[pageName]) !== templateLines(after?.templates?.[pageName])
      )
        mark(name);
    }
    for (const name of syncedNames(after)) {
      if (syncedJson(before, name) !== syncedJson(after, name)) mark(name);
    }
  }, []);

  // Every change goes through here: local state first, then the preview and autosave follow.
  // Quick repeated changes to the same option (typing, dragging a slider) become one undo step.
  const update = useCallback(
    (mutator, coalesceKey) => {
      const current = dataRef.current;
      if (!current) return;
      // What the theme looked like before the first change made in this editor session (for Discard)
      if (!sessionStartRef.current) sessionStartRef.current = current;
      const history = historyRef.current;
      const now = Date.now();
      if (!(coalesceKey && history.lastKey === coalesceKey && now - history.lastTime < 800)) {
        history.past.push(current);
        if (history.past.length > 100) history.past.shift();
      }
      history.future = [];
      history.lastKey = coalesceKey || null;
      history.lastTime = now;
      const next = structuredClone(current);
      mutator(next);
      markSyncedChanges(current, next);
      dataRef.current = next;
      setData(next);
      setHistoryTick((t) => t + 1);
    },
    [markSyncedChanges]
  );

  // Discard: back to the theme as it was before this session's first change. It is one more step,
  // so Undo brings the changes back; autosave saves the result like any other change.
  const discardSession = useCallback(() => {
    const start = sessionStartRef.current;
    if (!start || !dataRef.current || dataRef.current === start) return;
    if (!window.confirm("Discard the changes made since you opened the editor? You can undo this."))
      return;
    update((d) => {
      for (const key of Object.keys(d)) delete d[key];
      Object.assign(d, structuredClone(start));
    });
  }, [update]);

  const undo = useCallback(() => {
    const history = historyRef.current;
    if (!history.past.length) return;
    history.future.push(dataRef.current);
    const previous = history.past.pop();
    history.lastKey = null;
    markSyncedChanges(dataRef.current, previous);
    dataRef.current = previous;
    setData(previous);
    setHistoryTick((t) => t + 1);
  }, [markSyncedChanges]);

  const redo = useCallback(() => {
    const history = historyRef.current;
    if (!history.future.length) return;
    history.past.push(dataRef.current);
    const next = history.future.pop();
    history.lastKey = null;
    markSyncedChanges(dataRef.current, next);
    dataRef.current = next;
    setData(next);
    setHistoryTick((t) => t + 1);
  }, [markSyncedChanges]);

  // A finished upload replaces its temporary image everywhere (current data and undo history)
  function replaceImage(from, to) {
    const swap = (d) => {
      const text = JSON.stringify(d);
      return text.includes(from)
        ? JSON.parse(
            text.split(JSON.stringify(from).slice(1, -1)).join(JSON.stringify(to).slice(1, -1))
          )
        : d;
    };
    const history = historyRef.current;
    history.past = history.past.map(swap);
    history.future = history.future.map(swap);
    const next = swap(dataRef.current);
    if (next !== dataRef.current) {
      dataRef.current = next;
      setData(next);
    }
  }

  const uploads = useMemo(
    () => ({
      registerPendingImage: (url, dataUrl) => engineRef.current.registerPendingImage(url, dataUrl),
      begin: () => {
        saveRef.current.uploads += 1;
      },
      end: () => {
        saveRef.current.uploads = Math.max(0, saveRef.current.uploads - 1);
      },
      replace: (from, to) => engineRef.current.replaceImage(from, to),
    }),
    []
  );

  useLayoutEffect(() => {
    engineRef.current.replaceImage = replaceImage;
  });

  // Only the sample the open page shows can change what is rendered: another page's sample loading late
  // (the posts, pages or products lists arrive after the editor opens) must not render the preview again
  const previewTargetKey = previewKeyOf({
    page,
    product: sampleProductId,
    article: sampleArticle,
    collection: sampleCollection,
    q: sampleQuery,
    handle: samplePage,
    wishlistSamples: page === "wishlist" && wishlistSamples,
    customer:
      customerPage === "account"
        ? `account|${customerToken}`
        : `${customerPage}|${customerPage ? "" : customerToken}`,
  });

  // Full render when the preview first opens, the page (or the product or article it shows) changes or Refresh is pressed
  useEffect(() => {
    if (status === "ready") engineRef.current.renderFull();
  }, [status, previewKey, previewTargetKey]);

  // The address remembers the page, its product or post, and the open section (a refresh shows them again)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const put = (key, value) => (value ? params.set(key, value) : params.delete(key));
    put("page", page === "index" ? "" : page);
    put("product", page === "product" ? sampleProductId : "");
    put("article", page === "article" ? sampleArticle : "");
    put("collection", page === "collection" ? sampleCollection : "");
    put("handle", basePage(page) === "page" ? samplePage : "");
    put("section", selected);
    // Only used once, when coming back from "Edit product"
    ["block", "part", "edit", "scroll"].forEach((key) => params.delete(key));
    put("customer", customerPage);
    // Kept on every page, so the signed-in preview customer survives going elsewhere and a refresh
    put("ct", customerToken);
    const query = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}`
    );
  }, [
    page,
    sampleProductId,
    sampleArticle,
    sampleCollection,
    samplePage,
    selected,
    customerPage,
    customerToken,
  ]);

  // A store link followed in the preview ("/products/<id>", "/collections/all", "/blog/<handle>", "/"):
  // open that page's own template here. In Edit mode its main section (e.g. Product information) is
  // selected; with Edit mode Off nothing is selected. The page it came from is kept for "Back".
  function openStorePage(path) {
    const [pathname, queryString] = path.split("?");
    const searchParams = new URLSearchParams(queryString || "");
    const qParam = searchParams.get("q") || "";
    const [first, second, third] = pathname.split("/").filter(Boolean);
    if (first === "account" && (second === "login" || second === "register")) {
      // Sign in / create account: shown in the preview; "Edit code" there opens templates/<page>.liquid
      setCustomerToken("");
      setCustomerPage(second);
      setSelected(null);
      return;
    }
    if (first === "account") {
      // The account page: the customer who just signed in (their link token), else sample customer data
      // Keep the customer already signed in when the link carries no token (e.g. the header's Account link)
      setCustomerToken((prev) => searchParams.get("ct") || prev);
      setCustomerPage("account");
      setSelected(null);
      return;
    }
    setCustomerPage("");
    let next = "index";
    if (first === "products" && second) next = "product";
    else if (first === "collections" || first === "search") next = "collection";
    else if (first === "blog") next = second && !third ? "article" : "blog";
    else if (first === "pages" && second) next = "page";
    else if (first === "checkout") next = "checkout";
    else if (first === "cart") next = "cart";
    else if (first === "wishlist") next = "wishlist";
    if (next === "cart" && !dataRef.current?.templates?.cart) {
      if (dataRef.current?.templates) {
        dataRef.current.templates.cart = { order: [], sections: {} };
      }
    }
    if (next === "wishlist" && !dataRef.current?.templates?.wishlist) {
      if (dataRef.current?.templates) {
        dataRef.current.templates.wishlist = { order: [], sections: {} };
      }
    }
    if (next === "checkout" && !dataRef.current?.templates?.checkout) {
      if (dataRef.current?.templates) {
        dataRef.current.templates.checkout = {
          order: ["main"],
          sections: { main: { type: "main-checkout", settings: {} } },
        };
      }
    }
    if (!dataRef.current?.templates[next]) return;

    setBackStack((stack) => [
      ...stack.slice(-19),
      {
        page: pageRef.current,
        selected: selectedRef.current,
        product: sampleProductRef.current,
        article: sampleArticleRef.current,
        collection: sampleCollectionRef.current,
        q: sampleQueryRef.current,
        handle: samplePageRef.current,
      },
    ]);
    if (next === "collection") {
      setSampleQuery(qParam);
      sampleQueryRef.current = qParam;
      setSampleCollection(second && second !== "all" && second !== "search" ? second : "");
    }
    if (next === "product") setSampleProductId(second);
    if (next === "article") setSampleArticle(second);
    if (next === "page") setSamplePage(second);

    const template = dataRef.current.templates[next];
    const main =
      template.order.find((id) => template.sections[id]?.type === MAIN_SECTION[basePage(next)]) ||
      null;
    setPage(next);
    setAdding(false);
    // Only select the main section when Edit mode is already on; with it Off nothing gets selected
    setSelected(editModeRef.current ? main : null);
  }

  // "Back": the page (and section) open before the last store link was followed
  function goBack() {
    const previous = backStack[backStack.length - 1];
    if (!previous) return;
    setBackStack((stack) => stack.slice(0, -1));
    setCustomerPage("");
    if (previous.product) setSampleProductId(previous.product);
    if (previous.article) setSampleArticle(previous.article);
    if (previous.page === "collection") {
      setSampleCollection(previous.collection || "");
      setSampleQuery(previous.q || "");
      sampleQueryRef.current = previous.q || "";
    }
    if (previous.handle) setSamplePage(previous.handle);
    setPage(previous.page);
    setAdding(false);
    setSelected(
      previous.selected && dataRef.current?.templates[previous.page]?.sections[previous.selected]
        ? previous.selected
        : null
    );
  }

  useLayoutEffect(() => {
    engineRef.current.openStorePage = openStorePage;
    // The product page's "< Back" inside the preview: step back through the pages opened here,
    // or open the link's own target when the product was the first page shown
    engineRef.current.previewBack = (fallback) => {
      if (backStack.length) goBack();
      else if (
        typeof fallback === "string" &&
        fallback.startsWith("/") &&
        !fallback.startsWith("//")
      )
        openStorePage(fallback);
      else openStorePage("/collections/all");
    };
  });

  // Each change: patch the preview (next frame) and schedule a background save
  useEffect(() => {
    if (status !== "ready") return;
    engineRef.current.scheduleSync();
    syncedRef.current.quickSave = false;
    scheduleSave();
  }, [data, customizer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Selecting a section or block only moves the outline in the preview (shown in Edit mode);
  // picked in the sections list, the preview also scrolls to it
  useEffect(() => {
    const scroll = !fromPreviewRef.current;
    fromPreviewRef.current = false;
    engineRef.current.postToPreview({
      type: "select",
      id: selected || "",
      block:
        selectedBlock !== null && selectedChild !== null
          ? `${selectedBlock}.${selectedChild}`
          : selectedBlock,
      scroll,
    });
  }, [selected, selectedBlock, selectedChild]);

  // Edit mode on/off: just a message, the preview is not reloaded
  useEffect(() => {
    const sync = syncRef.current;
    if (editMode && sync.away) {
      // The preview shows another store page (a link was followed): back to Home to edit it
      sync.away = false;
      setPreviewKey((k) => k + 1);
      return;
    }
    engineRef.current.postToPreview({ type: "mode", edit: editMode });
  }, [editMode]);

  // Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Ctrl+Y), except while typing in a field
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const el = e.target;
      if (el.closest?.("input,textarea,select,[contenteditable=true],[contenteditable='']")) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  // Move section `id` before or after `targetId` on the current page
  const moveSectionTo = useCallback(
    (pageName, id, targetId, after) => {
      update((d) => {
        const t = d.templates[pageName];

        if (!t.sections[id] || !t.sections[targetId] || id === targetId) return;

        const order = t.order.filter((s) => s !== id);

        order.splice(order.indexOf(targetId) + (after ? 1 : 0), 0, id);

        t.order = order;
      });
    },
    [update]
  );

  // Messages from the preview: drag a section there, click to select it, keep the scroll position
  useEffect(() => {
    function onMessage(event) {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;

      const message = event.data;

      if (!message || message.source !== "tss-preview") return;

      if (message.type !== "context" && message.type !== "scroll") setContextMenu(null);

      if (message.type === "ready") {
        // The preview loaded: send what was waiting, re-send local images, then catch up with edits
        const sync = syncRef.current;
        sync.ready = true;
        const waiting = sync.queue;
        sync.queue = [];
        sync.away = false;
        Object.entries(sync.images).forEach(([url, dataUrl]) =>
          waiting.unshift({ type: "pending-image", url, dataUrl })
        );
        waiting.push({ type: "mode", edit: editModeRef.current });
        waiting.push({
          type: "select",
          id: selectedRef.current || "",
          block: selectedBlockRef.current,
        });
        waiting.forEach((m) => event.source.postMessage({ source: "tss-editor", ...m }, "*"));
        engineRef.current.scheduleSync();
      } else if (message.type === "patched") {
        // A section swap the customizer timed: "change made -> preview updated"
        const waiting = syncedRef.current.waiting[message.token];
        if (waiting) {
          delete syncedRef.current.waiting[message.token];
          const ms =
            waiting.clock === "epoch" ? Date.now() - waiting.at : performance.now() - waiting.at;
          if (ms >= 0) postSyncTiming(waiting.kind, ms);
        }
      } else if (message.type === "need-reload") {
        engineRef.current.renderFull();
      } else if (message.type === "scroll") {
        scrollRef.current = Math.max(0, Number(message.y) || 0);
      } else if (message.type === "navigate" && typeof message.path === "string") {
        // A product, collection, blog or post link was clicked: open that page's template here
        engineRef.current.openStorePage(message.path);
      } else if (message.type === "back") {
        engineRef.current.previewBack(message.fallback);
      } else if (message.type === "leaving") {
        // Edit mode off and a link was followed: the editor page is gone until the preview reloads
        syncRef.current.ready = false;
        syncRef.current.away = true;
      } else if (
        message.type === "context" &&
        typeof message.id === "string" &&
        editModeRef.current
      ) {
        // Edit mode: right-click selects the section or block and offers "Edit code"
        const section = dataRef.current && sectionIn(dataRef.current, pageRef.current, message.id);
        if (!message.id || message.id === "page-snippet") {
          // Nothing under the pointer: the cart and wishlist pages have no sections, only their snippet
          setSelected(null);
          if (pageRef.current === "cart" || pageRef.current === "wishlist") {
            const frame = iframeRef.current.getBoundingClientRect();
            setContextMenu({
              x: frame.left + (Number(message.x) || 0),
              y: frame.top + (Number(message.y) || 0),
              file: getTemplateFileForPage(pageRef.current),
            });
          }
          return;
        }
        if (!section) {
          if (message.id) engineRef.current.selectUnknownSection(message.id, message.block);
          return;
        }
        const ref = parseBlockRef(message.block);
        const block = ref.block !== null && section.blocks?.[ref.block] ? ref.block : null;
        const child =
          block !== null && ref.child !== null && section.blocks[block].children?.[ref.child]
            ? ref.child
            : null;
        fromPreviewRef.current = true;
        if (message.id === selectedRef.current) {
          chooseBlock(block, child);
        } else {
          pendingBlockRef.current = block;
          pendingChildRef.current = child;
          setSelected(message.id);
        }
        const frame = iframeRef.current.getBoundingClientRect();
        setContextMenu({
          x: frame.left + (Number(message.x) || 0),
          y: frame.top + (Number(message.y) || 0),
          file: getCodeFileFor(section, block, pageRef.current),
        });
        return;
      } else if (
        message.type === "select" &&
        typeof message.id === "string" &&
        editModeRef.current
      ) {
        // Edit mode: a click in the preview selects a section or one of its blocks; empty space unselects
        if (message.id === "page-snippet") return; // the cart / wishlist snippet: no settings to show
        const section = dataRef.current && sectionIn(dataRef.current, pageRef.current, message.id);
        const ref = parseBlockRef(message.block);
        const block = ref.block !== null && section?.blocks?.[ref.block] ? ref.block : null;
        const child =
          block !== null && ref.child !== null && section.blocks[block].children?.[ref.child]
            ? ref.child
            : null;
        fromPreviewRef.current = true;
        setPreviewProduct(
          block !== null && child !== null && message.product
            ? { section: message.id, block, child, id: String(message.product) }
            : null
        );
        if (!message.id) {
          setSelected(null);
        } else if (section && message.id === selectedRef.current) {
          chooseBlock(block, child);
        } else if (section) {
          pendingBlockRef.current = block;
          pendingChildRef.current = child;
          setSelected(message.id);
        } else {
          // Not in this customizer yet (e.g. a synced section added after it opened)
          engineRef.current.selectUnknownSection(message.id, message.block);
        }
      } else if (
        message.type === "card-element" &&
        typeof message.element === "string" &&
        editModeRef.current
      ) {
        // Edit mode: a click on a part of a card that has no Product card block opens the theme's card settings
        fromPreviewRef.current = true;
        const group =
          message.element === "price" ? "prices" : message.element === "badge" ? "badges" : "cards";
        setSelectedBlock(null);
        setSelectedChild(null);
        setCardPick({ element: message.element, product: String(message.product || ""), group });
        setThemeGroup(group);
        setSelected("theme");
      } else if (
        message.type === "add-part" &&
        typeof message.id === "string" &&
        Number.isInteger(message.block) &&
        Number.isInteger(message.after) &&
        editModeRef.current
      ) {
        // Edit mode: the "+" under a card part opens that card's parts with "Add block" ready
        const section = dataRef.current && sectionIn(dataRef.current, pageRef.current, message.id);
        if (section?.blocks?.[message.block]?.children) {
          fromPreviewRef.current = true;
          if (message.id === selectedRef.current) {
            addPartAfter(message.block, message.after);
          } else {
            pendingBlockRef.current = message.block;
            pendingChildRef.current = null;
            pendingInsertRef.current = message.after;
            setSelected(message.id);
          }
        }
      } else if (message.type === "escape" && editModeRef.current) {
        setSelectedBlock(null);
        setSelectedChild(null);
        setSelected(null);
      } else if (
        message.type === "move-section" &&
        typeof message.id === "string" &&
        typeof message.target === "string"
      ) {
        moveSectionTo(pageRef.current, message.id, message.target, Boolean(message.after));
      }
    }

    window.addEventListener("message", onMessage);

    return () => window.removeEventListener("message", onMessage);
  }, [moveSectionTo]);

  // The menu closes on a click or Escape anywhere in the customizer (clicks in the preview are messages)
  useEffect(() => {
    if (!contextMenu) return undefined;
    const close = () => setContextMenu(null);
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("blur", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("blur", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);

  // A new section starts at the top with no block open (or the block clicked in the preview)
  useEffect(() => {
    setSelectedBlock(pendingBlockRef.current);
    pendingBlockRef.current = null;

    if (!selected) return;

    if (editScrollRef.current) editScrollRef.current.scrollTop = 0;

    setPanelOpen(true);
  }, [selected]);

  useEffect(() => {
    if (selectedBlock !== null && blockScrollRef.current) blockScrollRef.current.scrollTop = 0;
  }, [selectedBlock, selectedChild]);

  // A block opened (from the list, or by a click in the preview) starts with no part open, or with the part clicked
  useEffect(() => {
    setSelectedChild(pendingChildRef.current);
    pendingChildRef.current = null;
    setCardInsertAfter(pendingInsertRef.current);
    pendingInsertRef.current = null;
  }, [selected, selectedBlock]);

  // Escape steps back: part -> block -> section -> sections list
  useEffect(() => {
    if (!selected) return undefined;

    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (selectedChild !== null) setSelectedChild(null);
      else if (selectedBlock !== null) setSelectedBlock(null);
      else setSelected(null);
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [selected, selectedBlock, selectedChild]);

  // "Edit ... in theme settings" links under a card part's settings
  function openThemeGroup(group) {
    setThemeGroup(group);
    setSelected("theme");
  }

  // The "+" under a part: that card's parts open with the "Add block" menu ready to insert after it
  function addPartAfter(block, after) {
    if (block === selectedBlockRef.current) {
      setSelectedChild(null);
      setCardInsertAfter(after);
    } else {
      pendingChildRef.current = null;
      pendingInsertRef.current = after;
      setSelectedBlock(block);
    }
  }

  // Open a block of the selected section, and one of its parts: the same block just switches part
  function chooseBlock(block, child) {
    if (block === selectedBlockRef.current) {
      setSelectedChild(child);
    } else {
      pendingChildRef.current = child;
      setSelectedBlock(block);
    }
  }

  // ---- Copy styles / Paste styles ----
  // A target is { kind: "section", id } | { kind: "block", section, index } | { kind: "part", section, block, child }
  function styleTargetOf(d, t) {
    const sec = sectionIn(d, page, t.kind === "section" ? t.id : t.section);
    const sectionSpec = sec && schema.sections[sec.type];
    if (!sectionSpec) return null;
    if (t.kind === "section") {
      return { node: sec, fields: sectionSpec.settings, type: sec.type, name: sectionSpec.name };
    }
    const block = sec.blocks?.[t.kind === "block" ? t.index : t.block];
    const blockSpec = block && sectionSpec.blocks?.[block.type];
    if (!blockSpec) return null;
    if (t.kind === "block") {
      return { node: block, fields: blockSpec.settings, type: block.type, name: blockSpec.name };
    }
    const part = block.children?.[t.child];
    const partSpec = part && blockSpec.child_blocks?.[part.type];
    if (!partSpec) return null;
    return { node: part, fields: partSpec.settings, type: part.type, name: partSpec.name };
  }

  function copyStyles(target) {
    const found = styleTargetOf(dataRef.current, target);
    if (!found) return;
    const values = pickStyles(found.fields, found.node.settings);
    const count = Object.keys(values).length;
    if (!count) {
      setNotice(`${found.name} has no style settings to copy.`);
      return;
    }
    setStyleClip({ kind: target.kind, type: found.type, name: found.name, values });
    setNotice(`Copied ${count} style settings from ${found.name}.`);
  }

  // One undo step for the whole paste, whatever the number of targets. Only the same type of section or block:
  // with any other in the picked group nothing is changed.
  function pasteStyles(targets) {
    if (!styleClip) {
      setNotice('Nothing copied yet. Use "Copy styles" on a section or block first.');
      return;
    }
    const found = targets.map((t) => styleTargetOf(dataRef.current, t));
    const wrong = targets
      .map((t, i) => ({ t, f: found[i] }))
      .filter(({ t, f }) => !f || t.kind !== styleClip.kind || f.type !== styleClip.type);
    if (wrong.length) {
      const names = [...new Set(wrong.map(({ f }) => f?.name).filter(Boolean))].join(", ");
      setNotice(
        `Can't paste ${styleClip.name} styles onto ${names || "that item"}: styles only paste between the same type. Nothing was changed.`
      );
      return;
    }
    update((d) => {
      for (const t of targets) {
        const f = styleTargetOf(d, t);
        for (const [key, value] of Object.entries(styleClip.values)) {
          if (key in f.fields) f.node.settings[key] = structuredClone(value);
        }
      }
    });
    const noun = styleClip.kind === "section" ? "section" : "block";
    setNotice(`Pasted styles to ${targets.length} ${noun}${targets.length === 1 ? "" : "s"}.`);
  }

  // Shift + click: add / remove one section or block in the picked group (the open one counts as picked)
  function toggleMulti(kind, section, key, openKey) {
    setMulti((m) => {
      const same = m.kind === kind && m.page === page && m.section === section;
      const base = same ? m.keys : openKey !== null && openKey !== key ? [openKey] : [];
      const keys = base.includes(key) ? base.filter((k) => k !== key) : [...base, key];
      return { kind, page, section, keys };
    });
  }

  // The picked group counts only for the page and section it was picked on
  const pickedSections = multi.kind === "section" && multi.page === page ? multi.keys : [];

  const pickedBlocks =
    multi.kind === "block" && multi.page === page && multi.section === selected ? multi.keys : [];

  const sectionTargets = (id) =>
    (pickedSections.includes(id) ? pickedSections : [id]).map((key) => ({
      kind: "section",
      id: key,
    }));

  const blockStyleTargets = (section, index) =>
    (pickedBlocks.includes(index) ? pickedBlocks : [index]).map((i) => ({
      kind: "block",
      section,
      index: i,
    }));

  const template = data?.templates[page];

  // Alternate page templates the store has: every "page.<name>" in its templates
  const pageTemplateKeys = Object.keys(data?.templates || {})
    .filter((key) => PAGE_TEMPLATE_KEY.test(key))
    .sort();

  // Page templates added or deleted elsewhere (a new one, or the code editor) join / leave the open
  // data, its undo history and the saved copy, without touching edits made here
  async function syncPageTemplates() {
    const fresh = await getThemeSettings();
    const current = dataRef.current;
    if (!current) return;
    const wanted = Object.keys(fresh.templates).filter((key) => PAGE_TEMPLATE_KEY.test(key));
    const have = Object.keys(current.templates).filter((key) => PAGE_TEMPLATE_KEY.test(key));
    const added = wanted.filter((key) => !current.templates[key]);
    const gone = have.filter((key) => !fresh.templates[key]);
    if (!added.length && !gone.length) return;
    const apply = (d) => {
      const templates = { ...d.templates };
      added.forEach((key) => (templates[key] = fresh.templates[key]));
      gone.forEach((key) => delete templates[key]);
      return { ...d, templates };
    };
    const history = historyRef.current;
    history.past = history.past.map(apply);
    history.future = history.future.map(apply);
    lastSavedRef.current = { ...lastSavedRef.current, data: apply(lastSavedRef.current.data) };
    const next = apply(current);
    dataRef.current = next;
    setData(next);
    if (gone.includes(pageRef.current)) {
      setPage("page");
      setSelected(null);
    }
  }

  // "+ Add page template...": a copy of Page, as templates/page.<name>.liquid and .json in the code editor
  async function addPageTemplate() {
    const name = window.prompt("Name of the new page template (e.g. size guide)");
    if (!name || !name.trim()) return;
    try {
      const { key } = await createPageTemplate(name.trim());
      await syncPageTemplates();
      setPage(key);
      setSelected(null);
      setAdding(false);
      setBackStack([]);
      announceThemeChange("settings");
    } catch (e) {
      setError(e.message || "Could not create the template.");
    }
  }

  async function deletePageTemplate(key) {
    if (!window.confirm(`Delete the ${pageLabel(key)} template? Its pages go back to Page.`))
      return;
    try {
      await deleteThemePath(`templates/${key}.liquid`);
      await syncPageTemplates();
      await loadStorePages();
      setPreviewKey((k) => k + 1);
      announceThemeChange("settings");
    } catch (e) {
      setError(e.message || "Could not delete the template.");
    }
  }

  function moveSection(id, delta) {
    update((d) => {
      const order = d.templates[page].order;

      const i = order.indexOf(id);

      const j = i + delta;

      if (j < 0 || j >= order.length) return;

      [order[i], order[j]] = [order[j], order[i]];
    });
  }

  function insertSection(section, afterId = null) {
    if (template.order.length >= MAX_SECTIONS) {
      setError(`A page can have up to ${MAX_SECTIONS} sections.`);
      return null;
    }

    const id = newSectionId(section.type);

    update((d) => {
      const t = d.templates[page];
      t.sections[id] = section;
      const at = afterId ? t.order.indexOf(afterId) : -1;
      if (at === -1) t.order.push(id);
      else t.order.splice(at + 1, 0, id);
    });

    setSelected(id);

    return id;
  }

  // A blank, named section the owner fills with blocks (the default)
  function addCustomSection() {
    const name = newName.trim();

    if (!name) return;

    const spec = schema.sections.custom;

    insertSection({
      type: "custom",
      hidden: false,
      settings: { ...defaultsOf(spec.settings), heading: name },
      blocks: [],
    });

    setNewName("");
    setAdding(false);
  }

  // Quick start from one of the ready-made section types
  function addTemplateSection(type) {
    const spec = schema.sections[type];

    const settings = defaultsOf(spec.settings);

    if (newName.trim() && "heading" in settings) settings.heading = newName.trim();

    insertSection({
      type,
      hidden: false,
      settings,
      ...(spec.blocks
        ? { blocks: spec.default_blocks ? JSON.parse(JSON.stringify(spec.default_blocks)) : [] }
        : {}),
    });

    setNewName("");
    setAdding(false);
  }

  function duplicateSection(id) {
    if (template.order.length >= MAX_SECTIONS) {
      setError(`A page can have up to ${MAX_SECTIONS} sections.`);
      return;
    }

    const copyId = newSectionId(template.sections[id].type);

    update((d) => {
      const t = d.templates[page];

      const copy = structuredClone(t.sections[id]);

      if (copy.type === "custom" && copy.settings.heading) copy.settings.heading += " (copy)";

      t.sections[copyId] = copy;

      t.order.splice(t.order.indexOf(id) + 1, 0, copyId);
    });

    setSelected(copyId);
  }

  function startRename(id) {
    setRenaming(id);
    setRenameValue(template.sections[id].settings.heading || "");
  }

  function finishRename() {
    const id = renaming;

    setRenaming(null);

    if (!id || renameValue.trim() === (template.sections[id]?.settings.heading || "")) return;

    update((d) => {
      d.templates[page].sections[id].settings.heading = renameValue.trim();
    });
  }

  function updateBlocks(sectionId, mutate, coalesceKey) {
    update((d) => {
      const s = sectionIn(d, page, sectionId);
      s.blocks = s.blocks || [];
      mutate(s.blocks);
    }, coalesceKey);
  }

  function duplicateBlock(sectionId, index) {
    const target = sectionIn(data, page, sectionId);

    const max = schema.sections[target.type].max_blocks;

    if ((target.blocks || []).length >= max) return;

    updateBlocks(sectionId, (list) => list.splice(index + 1, 0, structuredClone(list[index])));
  }

  function toggleBlockHidden(sectionId, index) {
    updateBlocks(sectionId, (list) => {
      list[index].hidden = !list[index].hidden;
    });
  }

  function removeBlock(sectionId, index) {
    if (!window.confirm("Delete this block?")) return;

    updateBlocks(sectionId, (list) => list.splice(index, 1));

    setSelectedBlock(null);
  }

  // Every option back to its default; content blocks (and a custom section's name) are kept
  function resetSection(id) {
    if (
      !window.confirm(
        "Reset all options of this section to their defaults? Its content blocks are kept."
      )
    )
      return;

    update((d) => {
      const s = sectionIn(d, page, id);

      const defaults = defaultsOf(schema.sections[s.type].settings);

      if (s.type === "custom") defaults.heading = s.settings.heading;

      s.settings = defaults;
    });
  }

  function toggleHidden(id) {
    update((d) => {
      const s = d.templates[page].sections[id];

      s.hidden = !s.hidden;
    });
  }

  function removeSection(id) {
    if (!window.confirm("Delete this section? You can't undo this once you save.")) return;

    update((d) => {
      const t = d.templates[page];

      t.order = t.order.filter((s) => s !== id);

      delete t.sections[id];
    });

    if (selected === id) setSelected(null);
  }

  // Apply a finished drag
  function applyDrop(payload, target) {
    if (!target) return;

    update((d) => {
      const t = d.templates[page];

      if (payload.kind === "section") {
        if (target.kind !== "section" || target.id === payload.id) return;

        const order = t.order.filter((s) => s !== payload.id);

        order.splice(order.indexOf(target.id) + (target.after ? 1 : 0), 0, payload.id);

        t.order = order;

        return;
      }

      // A block: reorder inside its section, or move it into another section
      const from = sectionIn(d, page, payload.sectionId);

      const block = from?.blocks?.[payload.index];

      if (!block) return;

      const destinationId =
        target.kind === "block" ? target.sectionId : target.kind === "into" ? target.id : null;

      const destination = destinationId && sectionIn(d, page, destinationId);

      // A synced section's blocks stay in it (its block types are its own)
      if (destination !== from && (isSynced(d, payload.sectionId) || isSynced(d, destinationId)))
        return;

      // Only sections that accept this block type
      if (!destination || !schema.sections[destination.type].blocks?.[block.type]) return;

      const max = schema.sections[destination.type].max_blocks;

      if (destination !== from && (destination.blocks || []).length >= max) return;

      from.blocks.splice(payload.index, 1);

      destination.blocks = destination.blocks || [];

      if (target.kind === "block") {
        let to = target.index + (target.after ? 1 : 0);

        if (destination === from && payload.index < to) to -= 1;

        destination.blocks.splice(to, 0, block);
      } else {
        destination.blocks.push(block);
      }
    });
  }

  // Start a pointer drag (works for mouse, pen and touch)
  function startDrag(event, payload) {
    if (event.button !== undefined && event.button !== 0) return;

    event.preventDefault();

    let target = null;

    setDrag(payload);

    const move = (e) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);

      const blockEl = el?.closest("[data-drop-block]");

      const sectionEl = el?.closest("[data-drop-section]");

      target = null;

      if (payload.kind === "block" && blockEl) {
        const [sectionId, index] = blockEl.dataset.dropBlock.split("|");

        const box = blockEl.getBoundingClientRect();

        target = {
          kind: "block",
          sectionId,
          index: Number(index),
          after: e.clientY > box.top + box.height / 2,
        };
      } else if (sectionEl) {
        const id = sectionEl.dataset.dropSection;

        const box = sectionEl.getBoundingClientRect();

        target =
          payload.kind === "section"
            ? { kind: "section", id, after: e.clientY > box.top + box.height / 2 }
            : id === payload.sectionId
              ? null
              : { kind: "into", id };
      }

      setDropTarget(target);
    };

    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);

      applyDrop(payload, target);

      setDrag(null);
      setDropTarget(null);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  if (!store) {
    return (
      <CenteredMessage>
        You need a store first.{" "}
        <Link className="underline" to="/auth/onboarding">
          Set one up
        </Link>
        .
      </CenteredMessage>
    );
  }

  if (status !== "ready") {
    return <CenteredMessage>{status === "loading" ? "Loading theme..." : error}</CenteredMessage>;
  }

  const templateTypes = Object.entries(schema.sections).filter(
    ([type, spec]) => spec.pages.includes(basePage(page)) && !spec.required && type !== "custom"
  );

  const section = selected && selected !== "theme" ? sectionIn(data, page, selected) : null;

  // Keep showing the last edited item while the panel slides back to the list
  const editing = selected === "theme" || Boolean(section);

  if (editing) lastShownRef.current = selected;

  const shown = editing ? selected : lastShownRef.current;

  const shownSection = shown && shown !== "theme" ? sectionIn(data, page, shown) : null;

  const shownSpec = shownSection ? schema.sections[shownSection.type] : null;

  const editTitle =
    shown === "theme"
      ? "Theme settings"
      : shownSection
        ? shownSection.settings.heading || shownSpec.name
        : "";

  // The open block (kept while the panel slides back to the section)
  const blockOpen =
    editing &&
    shownSection &&
    selectedBlock !== null &&
    Boolean(shownSection.blocks?.[selectedBlock]);

  if (blockOpen) lastBlockRef.current = selectedBlock;

  const shownBlockIndex = blockOpen ? selectedBlock : lastBlockRef.current;

  const shownBlock =
    shownSection && shownBlockIndex !== null ? shownSection.blocks?.[shownBlockIndex] : null;

  const shownBlockSpec = shownBlock ? shownSpec.blocks[shownBlock.type] : null;

  const panelView = !editing ? 0 : blockOpen ? 2 : 1;

  // A Product card block lists its parts; one part can be open (its own settings)
  const isCardBlock = Boolean(shownBlock && shownBlockSpec?.child_blocks);

  const cardPart =
    blockOpen && isCardBlock && selectedChild !== null
      ? shownBlock.children?.[selectedChild]
      : null;

  const cardPartSpec = cardPart ? shownBlockSpec.child_blocks[cardPart.type] : null;

  const atTypeLimit =
    shownBlock && shownSpec?.type_limits?.[shownBlock.type] !== undefined
      ? (shownSection.blocks || []).filter((b) => b.type === shownBlock.type).length >=
        shownSpec.type_limits[shownBlock.type]
      : false;

  const editSubtitle =
    shown === "theme"
      ? "Colours, fonts, buttons, header and footer"
      : shownSpec
        ? shownSpec.name
        : "";

  // While a block is dragged, other sections that accept it are shown as drop targets
  const blockTargets =
    drag?.kind === "block" && shownSection
      ? template.order.filter((id) => {
          const target = template.sections[id];
          const moving = template.sections[drag.sectionId]?.blocks?.[drag.index];
          return (
            id !== drag.sectionId && moving && schema.sections[target.type].blocks?.[moving.type]
          );
        })
      : [];

  return (
    <FontsContext.Provider value={schema.fonts || []}>
      <StorePagesContext.Provider value={storePages}>
        <BlogPostsContext.Provider value={blogPosts}>
          <UploadsContext.Provider value={uploads}>
            <ThemeLinkContext.Provider value={openThemeGroup}>
              <div
                className={`flex h-screen flex-col bg-slate-50 text-ink ${drag ? "cursor-grabbing select-none" : ""}`}
              >
                {/* Top bar */}
                <header className="grid min-h-16 shrink-0 grid-cols-1 items-center gap-x-4 gap-y-2 bg-charcoal-navy px-3 py-3 sm:px-4 xl:grid-cols-[1fr_auto_1fr]">
                  <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1">
                    <Link
                      to="/admin/online-store"
                      onClick={(e) => {
                        if (
                          dirty &&
                          !window.confirm("Leave without saving? Your changes will be lost.")
                        )
                          e.preventDefault();
                      }}
                      className={tbButton}
                      title="Back to Online store"
                    >
                      <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                      <span className="hidden md:inline">Online store</span>
                    </Link>

                    <span className="text-white/25" aria-hidden="true">
                      /
                    </span>

                    <span className="flex min-w-0 items-baseline gap-2 px-2">
                      <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-white">
                        {store.storeName}
                      </span>
                      <span className="hidden text-xs font-medium text-white/50 sm:inline">
                        Customize
                      </span>
                    </span>
                  </nav>

                  {/* Centre: which page is being edited */}
                  <div className="flex min-w-0 flex-wrap items-center gap-2 xl:justify-center">
                    <button
                      type="button"
                      onClick={() => setPanelOpen((v) => !v)}
                      className={`${tbButton} lg:hidden`}
                      aria-expanded={panelOpen}
                    >
                      {panelOpen ? "Hide panel" : "Sections"}
                    </button>

                    {backStack.length > 0 && (
                      <button
                        type="button"
                        onClick={goBack}
                        className={tbButton}
                        title="Back to the page you came from"
                      >
                        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        {pageLabel(backStack[backStack.length - 1].page) || "Back"}
                      </button>
                    )}

                    <div className="relative flex min-w-48 flex-1 xl:w-72 xl:flex-none">
                      <LayoutTemplate
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-orange-600"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <select
                        value={
                          customerPage === "login"
                            ? LOGIN_PAGE
                            : customerPage === "register"
                              ? REGISTER_PAGE
                              : customerPage === "account"
                                ? ACCOUNT_PAGE
                                : page
                        }
                        onChange={(e) => {
                          const value = e.target.value;
                          if (value === NEW_TEMPLATE) {
                            addPageTemplate();
                            return;
                          }
                          if (
                            value === LOGIN_PAGE ||
                            value === REGISTER_PAGE ||
                            value === ACCOUNT_PAGE
                          ) {
                            // Login / register / account page: shown in the preview; its code is templates/<page>.liquid
                            setCustomerPage(
                              value === LOGIN_PAGE
                                ? "login"
                                : value === REGISTER_PAGE
                                  ? "register"
                                  : "account"
                            );
                            setSelected(null);
                            setAdding(false);
                            setBackStack([]);
                            return;
                          }
                          setCustomerPage("");
                          // A page template previews a page that uses it, when there is one
                          const own = storePages.find((p) => (p.template || "page") === value);
                          if (own) setSamplePage(own.handle);
                          setPage(value);
                          setSelected(null);
                          setAdding(false);
                          setBackStack([]);
                        }}
                        className={tbPageSelect}
                        aria-label="Page to edit"
                      >
                        {schema.pages.map((p) => (
                          <option key={p} value={p}>
                            {pageLabel(p)}
                          </option>
                        ))}
                        <optgroup label="Account pages">
                          <option value={LOGIN_PAGE}>Login page</option>
                          <option value={REGISTER_PAGE}>Register page</option>
                          <option value={ACCOUNT_PAGE}>Account page (sample customer)</option>
                        </optgroup>
                        <optgroup label="Page templates">
                          {pageTemplateKeys.map((key) => (
                            <option key={key} value={key}>
                              {pageLabel(key)}
                            </option>
                          ))}
                          <option value={NEW_TEMPLATE}>+ Add page template...</option>
                        </optgroup>
                      </select>
                    </div>

                    {PAGE_TEMPLATE_KEY.test(page) && (
                      <button
                        type="button"
                        onClick={() => deletePageTemplate(page)}
                        className={`${tbButton} hover:!bg-red-500/20 hover:!text-red-200`}
                        title="Delete this template; its pages go back to Page"
                      >
                        Delete template
                      </button>
                    )}

                    {/* The Article page previews one post at a time: pick which */}
                    {page === "article" && blogPosts.length > 0 && (
                      <select
                        value={sampleArticle}
                        onChange={(e) => setSampleArticle(e.target.value)}
                        className={tbSelect}
                        aria-label="Post to preview"
                      >
                        {blogPosts.map((p) => (
                          <option key={p.id} value={p.handle}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* The Page page previews one store page at a time: pick which */}
                    {basePage(page) === "page" && storePages.length > 0 && (
                      <select
                        value={samplePage}
                        onChange={(e) => setSamplePage(e.target.value)}
                        className={tbSelect}
                        aria-label="Page to preview"
                      >
                        {storePages.map((p) => (
                          <option key={p.id} value={p.handle}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* The Wishlist page shows the real list; samples are an explicit, preview-only choice */}
                    {page === "wishlist" && (
                      <label className="flex h-9 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full bg-white/[0.06] px-3.5 text-[13px] font-semibold text-white ring-1 ring-inset ring-white/15 [&_input]:accent-brand-gold-400">
                        <input
                          type="checkbox"
                          checked={wishlistSamples}
                          onChange={(e) => setWishlistSamples(e.target.checked)}
                        />
                        Sample products (preview only)
                      </label>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 xl:justify-end">
                    <AssistantButton tone="dark" />
                    <AiPageBuilderButton tone="dark" />

                    <div className={tbGroup}>
                      <a
                        id="edit-code-btn"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={`/editor-demo${(() => {
                          const themeId = startParams.get("theme") || getEditingThemeId();
                          const query = new URLSearchParams();
                          // A selected section or block opens its own file, otherwise the page template
                          const targetFile =
                            selected && shownSection
                              ? getCodeFileFor(shownSection, blockOpen ? selectedBlock : null, page)
                              : getTemplateFileForPage(page, customerPage);
                          if (targetFile) query.set("file", targetFile);
                          if (themeId) query.set("theme", themeId);
                          return query.toString() ? `?${query.toString()}` : "";
                        })()}`}
                        title="Open the theme code in the editor"
                        className={tbGroupItem}
                      >
                        <Code className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        Edit code
                      </a>

                      {previewUrl && (
                        <a
                          href={previewUrl}
                          onClick={(e) => {
                            // New tab, with the "Back to admin" bar; the store path of the page being edited
                            e.preventDefault();
                            openStorefront(
                              new URL(previewUrl).pathname.replace(/^\/s\/[^/]+/, "") || "/",
                              startParams.get("theme") || getEditingThemeId() || ""
                            );
                          }}
                          className={tbGroupItem}
                        >
                          Open theme
                          <ExternalLink
                            className="-mr-0.5 h-3.5 w-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </a>
                      )}
                    </div>

                    <div className={tbGroup}>
                      <button
                        type="button"
                        onClick={undo}
                        disabled={!historyRef.current.past.length}
                        className={tbSegment}
                        aria-label="Undo"
                        title="Undo (Ctrl+Z)"
                      >
                        <Undo className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={redo}
                        disabled={!historyRef.current.future.length}
                        className={tbSegment}
                        aria-label="Redo"
                        title="Redo (Ctrl+Shift+Z)"
                      >
                        <Redo className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>

                    <span
                      role="status"
                      aria-live="polite"
                      className="hidden min-w-0 items-center gap-1.5 px-1 text-xs font-bold tracking-[0.01em] sm:flex"
                    >
                      {saveState === "saved" && (
                        <span className="flex items-center gap-1.5 text-white/60">
                          <Check strokeWidth={2.2} className="h-3.5 w-3.5" aria-hidden="true" />
                          All changes saved
                        </span>
                      )}
                      {saveState === "pending" && (
                        <span className="flex items-center gap-1.5 text-white">
                          <span className="h-[7px] w-[7px] rounded-full bg-brand-gold-400" />
                          Unsaved changes
                        </span>
                      )}
                      {saveState === "saving" && (
                        <span className="flex items-center gap-1.5 text-white/75">
                          <span className="h-[7px] w-[7px] animate-pulse rounded-full bg-white/60 motion-reduce:animate-none" />
                          Saving...
                        </span>
                      )}
                      {saveState === "error" && (
                        <span
                          className="flex items-center gap-1.5 text-brand-gold-400"
                          title={saveError}
                        >
                          <AlertTriangle
                            className="h-3.5 w-3.5"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          Couldn't save
                          <button
                            type="button"
                            className="font-medium underline"
                            onClick={() => engineRef.current.flushSave()}
                          >
                            Retry now
                          </button>
                        </span>
                      )}
                      {saveState === "invalid" && (
                        <span
                          className="flex max-w-65 items-center gap-1.5 text-brand-gold-400"
                          title={saveError}
                        >
                          <AlertTriangle
                            className="h-3.5 w-3.5 shrink-0"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <span className="truncate">Couldn't save: {saveError}</span>
                          <button
                            type="button"
                            className="shrink-0 font-medium underline"
                            onClick={undo}
                          >
                            Undo
                          </button>
                        </span>
                      )}
                    </span>

                    {historyRef.current.past.length > 0 && (
                      <button
                        type="button"
                        onClick={discardSession}
                        className={tbButton}
                        title="Go back to the theme as it was when you opened the editor"
                      >
                        Discard changes
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => engineRef.current.flushSave()}
                      disabled={!dirty || saveState === "saving"}
                      className={tbPrimary}
                      title="Save your changes to the storefront"
                    >
                      <Save className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                      Save
                    </button>
                  </div>
                </header>

                {error && (
                  <p
                    role="alert"
                    className="flex items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700"
                  >
                    {error}
                    <button
                      type="button"
                      className="text-xs underline"
                      onClick={() => setError("")}
                    >
                      Dismiss
                    </button>
                  </p>
                )}

                {notice && (
                  <p
                    role="status"
                    className="border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800"
                  >
                    {notice}
                  </p>
                )}

                <div className="relative flex min-h-0 flex-1">
                  {/* Side panel: list view and edit view slide inside the same panel */}
                  {/* On desktop the panel is a thin rail while nothing is selected (it peeks open over the preview on hover/focus) */}
                  {/* and stays open, beside the preview, for as long as a section or the theme is selected */}
                  <div
                    className={`group/side transition-[width] duration-200 ease-out motion-reduce:transition-none lg:relative lg:z-30 lg:shrink-0 ${
                      editing ? "lg:w-85" : "lg:w-14"
                    }`}
                  >
                    <aside
                      className={`absolute inset-y-0 left-0 z-30 w-85 max-w-[90vw] shrink-0 overflow-hidden border-r border-slate-200 bg-white shadow-xl transition-[transform,width] duration-200 ease-out motion-reduce:transition-none lg:max-w-none lg:translate-x-0 ${
                        editing
                          ? "lg:w-85 lg:shadow-none"
                          : "lg:w-14 lg:shadow-none lg:group-focus-within/side:w-85 lg:group-focus-within/side:shadow-xl lg:group-hover/side:w-85 lg:group-hover/side:shadow-xl"
                      } ${panelOpen ? "translate-x-0" : "-translate-x-full"}`}
                    >
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-x-0 top-0 hidden justify-center pt-4 text-slate-500 transition-opacity duration-150 ${
                          editing
                            ? "lg:hidden"
                            : "lg:flex lg:group-focus-within/side:opacity-0 lg:group-hover/side:opacity-0"
                        }`}
                      >
                        <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div
                        className={`flex h-full w-255 transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none ${
                          editing
                            ? "lg:opacity-100"
                            : "lg:opacity-0 lg:group-focus-within/side:opacity-100 lg:group-hover/side:opacity-100"
                        } ${
                          panelView === 2
                            ? "-translate-x-2/3"
                            : panelView === 1
                              ? "-translate-x-1/3"
                              : "translate-x-0"
                        }`}
                      >
                        {/* List view (keeps its scroll position while editing) */}
                        <div
                          className="flex h-full w-1/3 flex-col overflow-y-auto text-ink"
                          inert={panelView !== 0}
                          aria-hidden={panelView !== 0}
                        >
                          <h2 className="px-4 pb-1 pt-5 text-2xl font-semibold tracking-[-0.015em] text-ink">
                            {pageLabel(page)}
                          </h2>

                          <GroupHeading>Header</GroupHeading>

                          <LayoutRows
                            part="top"
                            selected={selected}
                            themeGroup={themeGroup}
                            synced={data.sections}
                            onOpen={(group) => {
                              // A synced section (the header) has its own panel: its options come from its file
                              if (isSynced(data, group)) {
                                setSelected(group);
                                return;
                              }
                              setCardPick(null);
                              setThemeGroup(group);
                              setSelected("theme");
                            }}
                          />

                          <GroupHeading count={template.order.length}>Template</GroupHeading>

                          {/* The page's sections as one stack: a spine runs through the tiles down to Add section */}
                          <div className="relative before:absolute before:bottom-8 before:left-8 before:top-6 before:w-px before:bg-slate-200">
                            <ul className="px-2">
                              {template.order.map((id, i) => {
                                const s = template.sections[id];

                                const spec = schema.sections[s.type];

                                const name = s.settings.heading || spec.name;

                                const canRename = "heading" in spec.settings;

                                const lineHere =
                                  dropTarget?.kind === "section" && dropTarget.id === id;

                                const blockInto =
                                  dropTarget?.kind === "into" && dropTarget.id === id;

                                const isSelected = selected === id;

                                const showType =
                                  s.type !== "custom" &&
                                  name.trim().toLowerCase() !== spec.name.toLowerCase();

                                const menuOpen = rowMenu === id;

                                // Actions appear on hover/focus (always on touch screens); stay visible while the menu is open
                                const reveal = menuOpen
                                  ? "flex"
                                  : "hidden group-hover:flex group-focus-within:flex [@media(hover:none)]:flex";

                                const blockCount = s.blocks?.length || 0;

                                return (
                                  <li
                                    key={id}
                                    data-drop-section={id}
                                    className={`relative ${drag?.kind === "section" && drag.id === id ? "opacity-40" : ""}`}
                                  >
                                    {lineHere && <DropLine after={dropTarget.after} />}

                                    <div
                                      className={`group flex min-h-12 items-center gap-3 rounded-lg py-1.5 pl-1.5 pr-1 text-[13px] transition-colors ${
                                        blockInto
                                          ? "bg-slate-100 ring-2 ring-inset ring-orange-600"
                                          : pickedSections.includes(id)
                                            ? "bg-orange-600/10 ring-1 ring-inset ring-orange-600"
                                            : isSelected
                                              ? "bg-slate-100 ring-1 ring-inset ring-slate-200"
                                              : "hover:bg-slate-50"
                                      }`}
                                    >
                                      {/* The type icon turns into the drag handle on hover */}
                                      <span
                                        className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                                          isSelected
                                            ? "bg-orange-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_6px_-2px_rgba(17,24,39,0.6)] [&_svg]:!text-white"
                                            : s.hidden
                                              ? "bg-slate-50 text-slate-400 ring-1 ring-inset ring-slate-200 [&_svg]:!text-current"
                                              : "bg-white text-slate-500 shadow-xs ring-1 ring-inset ring-slate-200 group-hover:text-ink group-hover:ring-slate-300 [&_svg]:!text-current"
                                        }`}
                                      >
                                        {(() => {
                                          const SectionIcon =
                                            SECTION_ICONS[s.type] || SECTION_ICONS.custom;
                                          return (
                                            <SectionIcon
                                              className="h-4 w-4 group-hover:invisible group-focus-within:invisible [@media(hover:none)]:invisible"
                                              strokeWidth={1.75}
                                              aria-hidden="true"
                                            />
                                          );
                                        })()}
                                        <span className="invisible absolute inset-0 flex items-center justify-center group-hover:visible group-focus-within:visible [@media(hover:none)]:visible">
                                          <DragHandle
                                            label={`Move ${name}`}
                                            onPointerDown={(e) =>
                                              startDrag(e, { kind: "section", id })
                                            }
                                            onKeyDown={(e) => {
                                              if (e.key === "ArrowUp" && i > 0) {
                                                e.preventDefault();
                                                moveSection(id, -1);
                                              }
                                              if (
                                                e.key === "ArrowDown" &&
                                                i < template.order.length - 1
                                              ) {
                                                e.preventDefault();
                                                moveSection(id, 1);
                                              }
                                            }}
                                          />
                                        </span>
                                      </span>

                                      {renaming === id ? (
                                        <input
                                          autoFocus
                                          value={renameValue}
                                          maxLength={200}
                                          aria-label="Section name"
                                          onChange={(e) => setRenameValue(e.target.value)}
                                          onBlur={finishRename}
                                          onKeyDown={(e) => {
                                            if (e.key === "Enter") finishRename();
                                            if (e.key === "Escape") {
                                              e.preventDefault();
                                              setRenaming(null);
                                            }
                                          }}
                                          className="h-7 min-w-0 flex-1 rounded border border-orange-600 bg-white px-2 text-sm outline-none"
                                        />
                                      ) : (
                                        <button
                                          type="button"
                                          className="flex min-w-0 flex-1 flex-col justify-center text-left"
                                          onClick={(e) => {
                                            if (e.shiftKey) {
                                              e.preventDefault();
                                              toggleMulti(
                                                "section",
                                                "",
                                                id,
                                                selected && selected !== "theme" ? selected : null
                                              );
                                              return;
                                            }
                                            setMulti({ kind: "", page: "", section: "", keys: [] });
                                            setSelected(id);
                                          }}
                                          onDoubleClick={() => canRename && startRename(id)}
                                          title={
                                            showType
                                              ? `${name} (${spec.name}). Shift + click to select several`
                                              : `${name}. Shift + click to select several`
                                          }
                                        >
                                          <span
                                            className={`truncate leading-snug ${isSelected ? "font-semibold text-ink" : s.hidden ? "font-medium text-slate-400" : "font-medium text-ink"}`}
                                          >
                                            {name}
                                          </span>
                                          {(s.hidden || showType || blockCount > 0) && (
                                            <span className="flex min-w-0 items-center gap-1.5 text-[11px] leading-snug text-slate-500">
                                              {s.hidden && (
                                                <span className="flex shrink-0 items-center gap-1 font-bold tracking-[0.01em] text-ink">
                                                  <span
                                                    aria-hidden="true"
                                                    className="h-[7px] w-[7px] rounded-full bg-slate-400"
                                                  />
                                                  Hidden
                                                </span>
                                              )}
                                              {s.hidden && (showType || blockCount > 0) && (
                                                <span aria-hidden="true">·</span>
                                              )}
                                              {showType && (
                                                <span className="truncate">{spec.name}</span>
                                              )}
                                              {showType && blockCount > 0 && (
                                                <span aria-hidden="true">·</span>
                                              )}
                                              {blockCount > 0 && (
                                                <span className="shrink-0 tabular-nums">
                                                  {blockCount}{" "}
                                                  {blockCount === 1 ? "block" : "blocks"}
                                                </span>
                                              )}
                                            </span>
                                          )}
                                        </button>
                                      )}

                                      {renaming !== id && !spec.required && (
                                        <div className="flex shrink-0 items-center">
                                          {/* Hidden sections keep the crossed-out eye visible */}
                                          <span className={s.hidden ? "flex" : reveal}>
                                            <button
                                              type="button"
                                              onClick={() => toggleHidden(id)}
                                              className={iconButton}
                                              aria-label={
                                                s.hidden ? `Show ${name}` : `Hide ${name}`
                                              }
                                              aria-pressed={!s.hidden}
                                              title={s.hidden ? "Hidden. Click to show" : "Hide"}
                                            >
                                              <EyeIcon hidden={s.hidden} />
                                            </button>
                                          </span>

                                          <div className={`relative ${reveal}`}>
                                            <button
                                              type="button"
                                              onClick={() => setRowMenu(menuOpen ? null : id)}
                                              className={iconButton}
                                              aria-label={`More actions for ${name}`}
                                              aria-haspopup="menu"
                                              aria-expanded={menuOpen}
                                            >
                                              <MoreHorizontal
                                                className="h-4 w-4"
                                                strokeWidth={1.75}
                                                aria-hidden="true"
                                              />
                                            </button>

                                            {menuOpen && (
                                              <div
                                                role="menu"
                                                data-row-menu
                                                className="absolute right-0 top-full z-20 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1 text-sm text-ink shadow-lg"
                                              >
                                                {canRename && (
                                                  <button
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => {
                                                      setRowMenu(null);
                                                      startRename(id);
                                                    }}
                                                    className="block w-full rounded-md px-2.5 py-1.5 text-left font-medium text-ink hover:bg-slate-100"
                                                  >
                                                    Rename
                                                  </button>
                                                )}
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => {
                                                    setRowMenu(null);
                                                    duplicateSection(id);
                                                  }}
                                                  className="block w-full rounded-md px-2.5 py-1.5 text-left font-medium text-ink hover:bg-slate-100"
                                                >
                                                  Duplicate
                                                </button>
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => {
                                                    setRowMenu(null);
                                                    copyStyles({ kind: "section", id });
                                                  }}
                                                  className="block w-full rounded-md px-2.5 py-1.5 text-left font-medium text-ink hover:bg-slate-100"
                                                >
                                                  Copy styles
                                                </button>
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => {
                                                    setRowMenu(null);
                                                    pasteStyles(sectionTargets(id));
                                                  }}
                                                  className="block w-full rounded-md px-2.5 py-1.5 text-left font-medium text-ink hover:bg-slate-100"
                                                >
                                                  Paste styles
                                                  {pickedSections.includes(id) &&
                                                  pickedSections.length > 1
                                                    ? ` (${pickedSections.length})`
                                                    : ""}
                                                </button>
                                                <div className="my-1 h-px bg-slate-100" />
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => {
                                                    setRowMenu(null);
                                                    removeSection(id);
                                                  }}
                                                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-semibold text-red-600 hover:bg-red-50"
                                                >
                                                  <Trash2
                                                    className="h-3.5 w-3.5"
                                                    strokeWidth={2}
                                                    aria-hidden="true"
                                                  />
                                                  Delete
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>

                            {template.order.length === 0 && (
                              <p className="px-4 py-2 text-xs text-slate-600">
                                No sections yet. Your store shows a simple default layout until you
                                add one.
                              </p>
                            )}

                            {/* Add section */}
                            <div className="px-2 pb-2">
                              {adding ? (
                                <div className="relative rounded-xl bg-white p-3 text-ink shadow-lg">
                                  <label
                                    className="block text-xs font-medium text-violet-600"
                                    htmlFor="new-section-name"
                                  >
                                    Section name
                                  </label>

                                  <div className="mt-1.5 flex items-center gap-1.5">
                                    <input
                                      id="new-section-name"
                                      autoFocus
                                      value={newName}
                                      maxLength={200}
                                      placeholder="e.g. Our story"
                                      onChange={(e) => setNewName(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          addCustomSection();
                                        }
                                        if (e.key === "Escape") {
                                          setAdding(false);
                                          setNewName("");
                                        }
                                      }}
                                      className="h-9 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 text-sm outline-none focus:border-orange-600"
                                    />

                                    <button
                                      type="button"
                                      onClick={addCustomSection}
                                      disabled={!newName.trim()}
                                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-40"
                                      aria-label="Add section"
                                      title="Add section"
                                    >
                                      <Check
                                        strokeWidth={2.2}
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAdding(false);
                                        setNewName("");
                                      }}
                                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:text-ink"
                                      aria-label="Cancel"
                                      title="Cancel"
                                    >
                                      <X strokeWidth={2} className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                  </div>

                                  {templateTypes.length > 0 && (
                                    <>
                                      <p className="mt-3 mb-1.5 text-[11px] text-slate-600">
                                        Or start from a template:
                                      </p>

                                      <SearchPicker
                                        label="Search sections"
                                        autoFocus={false}
                                        emptyText="No section matches."
                                        items={templateTypes.map(([type, spec]) => ({
                                          key: type,
                                          name: spec.name,
                                        }))}
                                        onPick={addTemplateSection}
                                        onClose={() => {
                                          setAdding(false);
                                          setNewName("");
                                        }}
                                      />
                                    </>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setAdding(true)}
                                  className="group/add flex min-h-12 w-full items-center gap-3 rounded-lg py-1.5 pl-1.5 pr-1 text-left text-[13px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-ink"
                                >
                                  <span
                                    className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white transition-colors group-hover/add:border-brand-gold-400 group-hover/add:text-brand-gold-400"
                                    aria-hidden="true"
                                  >
                                    <Plus strokeWidth={2} className="h-4 w-4" aria-hidden="true" />
                                  </span>
                                  Add section
                                </button>
                              )}
                            </div>
                          </div>

                          <GroupHeading>Footer</GroupHeading>

                          <LayoutRows
                            part="bottom"
                            selected={selected}
                            themeGroup={themeGroup}
                            synced={data.sections}
                            onOpen={(group) => {
                              // A synced section (the footer) has its own panel: its options come from its file
                              if (isSynced(data, group)) {
                                setSelected(group);
                                return;
                              }
                              setCardPick(null);
                              setThemeGroup(group);
                              setSelected("theme");
                            }}
                          />

                          <div className="mt-auto border-t border-slate-200 p-3">
                            <button
                              type="button"
                              onClick={() => {
                                setThemeGroup(null);
                                setSelected("theme");
                              }}
                              aria-current={selected === "theme" ? "true" : undefined}
                              className={`group/theme flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors ${
                                selected === "theme"
                                  ? "bg-orange-600 text-white hover:bg-orange-700"
                                  : "border border-slate-200 bg-slate-50 text-ink hover:border-slate-300"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white ${
                                  selected === "theme" ? "bg-white/15" : "bg-orange-600"
                                }`}
                              >
                                <Sliders className="h-4 w-4" strokeWidth={2} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold">Theme settings</span>
                                <span
                                  className={`block text-xs ${selected === "theme" ? "text-white/70" : "text-slate-500"}`}
                                >
                                  Colors, fonts, buttons
                                </span>
                              </span>
                              <ChevronRight
                                className="h-4 w-4 shrink-0 opacity-60 transition-transform group-hover/theme:translate-x-0.5 motion-reduce:transition-none"
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>

                        {/* Edit view */}
                        <div
                          className="flex h-full w-1/3 flex-col bg-white text-ink"
                          inert={panelView !== 1}
                          aria-hidden={panelView !== 1}
                        >
                          <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-3">
                            <button
                              type="button"
                              onClick={() => {
                                setCardPick(null);
                                setSelected(null);
                              }}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-orange-600"
                              aria-label="Back to sections"
                              title="Back (Esc)"
                            >
                              <ArrowLeft strokeWidth={2} className="h-4 w-4" aria-hidden="true" />
                            </button>

                            <div className="min-w-0 flex-1">
                              <h2 className="truncate font-semibold leading-tight">{editTitle}</h2>
                              <p className="truncate text-xs text-slate-400">{editSubtitle}</p>
                            </div>

                            {shownSection && (
                              <StyleMenu
                                name={editTitle}
                                count={pickedSections.includes(shown) ? pickedSections.length : 1}
                                onCopy={() => copyStyles({ kind: "section", id: shown })}
                                onPaste={() => pasteStyles(sectionTargets(shown))}
                              />
                            )}
                          </div>

                          <div
                            ref={editScrollRef}
                            className={`min-h-0 flex-1 overflow-y-auto px-4`}
                          >
                            {shown === "theme" && cardPick && cardPick.group === themeGroup && (
                              <div className="border-b border-slate-100 py-3">
                                <p className="text-xs font-medium text-charcoal-navy">
                                  Product card
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  Name, price and images are edited in Products.
                                </p>
                                {cardPick.product && (
                                  <Link
                                    to={`/admin/online-store/products/${encodeURIComponent(cardPick.product)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-1 inline-block text-sm font-medium text-ink underline"
                                  >
                                    Edit this product
                                  </Link>
                                )}
                              </div>
                            )}
                            {shown === "theme" ? (
                              <GroupedFields
                                key={`theme-${themeGroup}`}
                                fields={schema.settings}
                                values={data.settings}
                                groups={(
                                  schema.theme_groups || [{ id: "store", label: "Store" }]
                                ).filter(
                                  // Synced sections (header, footer) are edited in their own panels (in the sections list)
                                  (group) => !isSynced(data, group.id)
                                )}
                                initialOpen={themeGroup}
                                exclusive
                                resetAny
                                collections={collections}
                                onChange={(key, value) =>
                                  update((d) => {
                                    d.settings[key] = value;
                                  }, `t:${key}`)
                                }
                              />
                            ) : shownSection ? (
                              <GroupedFields
                                key={shown}
                                fields={shownSpec.settings}
                                values={shownSection.settings}
                                groups={schema.groups || [{ id: "content", label: "Content" }]}
                                collections={collections}
                                products={products}
                                catalogErrors={catalogErrors}
                                onChange={(key, value) =>
                                  update((d) => {
                                    sectionIn(d, page, shown).settings[key] = value;
                                  }, `s:${shown}:${key}`)
                                }
                                extra={
                                  <>
                                    {shown === "header" && (
                                      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                                        <p>
                                          The mega menu's columns and links are edited in Admin &gt;
                                          Menus. The look is set by the Mega menu options above.
                                        </p>
                                        <Link
                                          className="mt-1 inline-block font-medium text-ink underline"
                                          to="/admin/online-store/content/menus"
                                          target="_blank"
                                          rel="noreferrer"
                                        >
                                          Edit menu columns
                                        </Link>
                                      </div>
                                    )}

                                    {shownSpec.blocks && (
                                      <SectionBlocks
                                        key={`blocks-${shown}`}
                                        sectionId={shown}
                                        spec={shownSpec}
                                        blocks={shownSection.blocks || []}
                                        drag={drag}
                                        dropTarget={dropTarget}
                                        startDrag={startDrag}
                                        onChange={(mutate) => updateBlocks(shown, mutate)}
                                        onOpen={(index) => setSelectedBlock(index)}
                                        onDuplicate={(index) => duplicateBlock(shown, index)}
                                        onToggle={(index) => toggleBlockHidden(shown, index)}
                                        onRemove={(index) => removeBlock(shown, index)}
                                        multi={pickedBlocks}
                                        onMultiSelect={(index) =>
                                          toggleMulti("block", shown, index, selectedBlock)
                                        }
                                        onCopyStyles={(index) =>
                                          copyStyles({ kind: "block", section: shown, index })
                                        }
                                        onPasteStyles={(index) =>
                                          pasteStyles(blockStyleTargets(shown, index))
                                        }
                                      />
                                    )}

                                    {blockTargets.length > 0 && (
                                      <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-100 p-2">
                                        <p className="px-1 pb-1.5 text-[11px] font-medium text-slate-600">
                                          Drop on a section to move the block there
                                        </p>

                                        <ul className="grid gap-1">
                                          {blockTargets.map((id) => (
                                            <li
                                              key={id}
                                              data-drop-section={id}
                                              className={`truncate rounded-md border bg-white px-2.5 py-2 text-sm ${
                                                dropTarget?.kind === "into" && dropTarget.id === id
                                                  ? "border-orange-600 ring-2 ring-ink/20"
                                                  : "border-slate-200"
                                              }`}
                                            >
                                              {template.sections[id].settings.heading ||
                                                schema.sections[template.sections[id].type].name}
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}
                                  </>
                                }
                              />
                            ) : null}
                          </div>

                          {shownSection && (
                            <div className="flex shrink-0 items-center gap-1 border-t border-slate-200 bg-white px-3 py-2">
                              <button
                                type="button"
                                onClick={() => resetSection(shown)}
                                className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-orange-600"
                              >
                                Reset to default
                              </button>

                              <span className="flex-1" />

                              {!shownSpec.required && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => duplicateSection(shown)}
                                    className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-orange-600"
                                  >
                                    <Copy
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.75}
                                      aria-hidden="true"
                                    />
                                    Duplicate
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => removeSection(shown)}
                                    className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.75}
                                      aria-hidden="true"
                                    />
                                    Delete
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Block view */}
                        <div
                          className="flex h-full w-1/3 flex-col bg-white text-ink"
                          inert={panelView !== 2}
                          aria-hidden={panelView !== 2}
                        >
                          <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                cardPart ? setSelectedChild(null) : setSelectedBlock(null)
                              }
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-orange-600"
                              aria-label={
                                cardPart ? `Back to ${shownBlockSpec.name}` : "Back to section"
                              }
                              title="Back (Esc)"
                            >
                              <ArrowLeft strokeWidth={2} className="h-4 w-4" aria-hidden="true" />
                            </button>

                            <div className="min-w-0 flex-1">
                              <h2 className="truncate font-semibold leading-tight">
                                {cardPartSpec?.name || shownBlockSpec?.name || "Block"}
                              </h2>
                              <p className="truncate text-xs text-slate-400">
                                in{" "}
                                {cardPart
                                  ? shownBlockSpec.name
                                  : shownSection
                                    ? shownSection.settings.heading || shownSpec.name
                                    : ""}
                                {(cardPart ? cardPart.hidden : shownBlock?.hidden)
                                  ? " · Hidden"
                                  : ""}
                              </p>
                            </div>

                            {(cardPart || (shownBlock && !isCardBlock)) && (
                              <StyleMenu
                                name={cardPartSpec?.name || shownBlockSpec?.name || "Block"}
                                count={
                                  !cardPart && pickedBlocks.includes(shownBlockIndex)
                                    ? pickedBlocks.length
                                    : 1
                                }
                                onCopy={() =>
                                  copyStyles(
                                    cardPart
                                      ? {
                                          kind: "part",
                                          section: shown,
                                          block: shownBlockIndex,
                                          child: selectedChild,
                                        }
                                      : { kind: "block", section: shown, index: shownBlockIndex }
                                  )
                                }
                                onPaste={() =>
                                  pasteStyles(
                                    cardPart
                                      ? [
                                          {
                                            kind: "part",
                                            section: shown,
                                            block: shownBlockIndex,
                                            child: selectedChild,
                                          },
                                        ]
                                      : blockStyleTargets(shown, shownBlockIndex)
                                  )
                                }
                              />
                            )}
                          </div>

                          <div ref={blockScrollRef} className="min-h-0 flex-1 overflow-y-auto px-4">
                            {cardPart && cardPartSpec?.description && (
                              <div className="border-b border-slate-100 py-3">
                                <p className="text-xs text-slate-600">{cardPartSpec.description}</p>
                                {(cardPartSpec.links || []).map((link) => (
                                  <ThemeLink key={link.group} link={link} />
                                ))}
                              </div>
                            )}
                            {cardPart && cardPartSpec && (
                              <GroupedFields
                                key={`${shown}-${shownBlockIndex}-${selectedChild}-${cardPart.type}`}
                                initialOpen={
                                  Object.values(cardPartSpec.settings)[0]?.group || "content"
                                }
                                fields={cardPartSpec.settings}
                                values={cardPart.settings}
                                groups={schema.groups || [{ id: "content", label: "Content" }]}
                                collections={collections}
                                products={products}
                                catalogErrors={catalogErrors}
                                onChange={(key, value) =>
                                  updateBlocks(
                                    shown,
                                    (list) => {
                                      list[shownBlockIndex].children[selectedChild].settings[key] =
                                        value;
                                    },
                                    `bp:${shown}:${shownBlockIndex}:${selectedChild}:${key}`
                                  )
                                }
                              />
                            )}
                            {cardPart &&
                              previewProduct?.id &&
                              previewProduct.section === shown &&
                              previewProduct.block === selectedBlock &&
                              previewProduct.child === selectedChild && (
                                <div className="border-t border-slate-100 py-4">
                                  <Link
                                    to={`/admin/online-store/products/${encodeURIComponent(previewProduct.id)}`}
                                    target="_blank"
                                    className="text-sm font-medium text-ink underline"
                                    onClick={(e) => {
                                      // Carry the exact place in the address so the product page can come back to it
                                      e.preventDefault();
                                      const place = new URLSearchParams(window.location.search);
                                      place.set("section", selectedRef.current || "");
                                      place.set("block", String(selectedBlockRef.current ?? ""));
                                      place.set("part", String(selectedChildRef.current ?? ""));
                                      place.set("edit", editModeRef.current ? "1" : "");
                                      place.set("scroll", String(Math.round(scrollRef.current)));
                                      const back = new URLSearchParams();
                                      back.set("return", "customizer");
                                      back.set("cpath", window.location.pathname);
                                      place.forEach((v, k) => {
                                        if (v) back.set(k, v);
                                      });
                                      productTabOpenRef.current = true;
                                      // No "noopener": the product tab needs to find this one to focus it
                                      window.open(
                                        `/admin/online-store/products/${encodeURIComponent(previewProduct.id)}?${back}`,
                                        "_blank"
                                      );
                                    }}
                                  >
                                    Edit product
                                  </Link>
                                  <p className="mt-1 text-xs text-slate-500">
                                    Opens the product you clicked. Its real price, title and images
                                    are changed there, not in the customizer.
                                  </p>
                                </div>
                              )}
                            {cardPart &&
                              !(
                                previewProduct?.id &&
                                previewProduct.section === shown &&
                                previewProduct.block === selectedBlock &&
                                previewProduct.child === selectedChild
                              ) && (
                                <div className="border-t border-slate-100 py-4">
                                  <p className="text-xs text-slate-500">
                                    Click a card in the preview to get an "Edit product" link here.
                                    Price, title and images are changed on the product page, not in
                                    the customizer.
                                  </p>
                                </div>
                              )}
                            {shownBlock && shownBlockSpec && !cardPart && !isCardBlock && (
                              <GroupedFields
                                key={`${shown}-${shownBlockIndex}-${shownBlock.type}`}
                                fields={shownBlockSpec.settings}
                                values={shownBlock.settings}
                                groups={schema.groups || [{ id: "content", label: "Content" }]}
                                collections={collections}
                                products={products}
                                catalogErrors={catalogErrors}
                                onChange={(key, value) =>
                                  updateBlocks(
                                    shown,
                                    (list) => {
                                      list[shownBlockIndex].settings[key] = value;
                                    },
                                    `b:${shown}:${shownBlockIndex}:${key}`
                                  )
                                }
                              />
                            )}
                            {isCardBlock && !cardPart && (
                              <CardChildren
                                key={`card-${shown}-${shownBlockIndex}`}
                                blockSpec={shownBlockSpec}
                                items={shownBlock.children || []}
                                selected={selectedChild}
                                insertAfter={cardInsertAfter}
                                onInsertDone={() => setCardInsertAfter(null)}
                                onOpen={(i) => setSelectedChild(i)}
                                onChange={(mutate) =>
                                  updateBlocks(
                                    shown,
                                    (list) => {
                                      list[shownBlockIndex].children =
                                        list[shownBlockIndex].children || [];
                                      mutate(list[shownBlockIndex].children);
                                    },
                                    `bc:${shown}:${shownBlockIndex}`
                                  )
                                }
                              />
                            )}
                            {shownBlock && shownBlockSpec?.nests && !isCardBlock && (
                              <GroupChildren
                                key={`children-${shown}-${shownBlockIndex}`}
                                spec={shownSpec}
                                items={shownBlock.children || []}
                                groups={schema.groups || [{ id: "content", label: "Content" }]}
                                collections={collections}
                                products={products}
                                catalogErrors={catalogErrors}
                                onChange={(mutate) =>
                                  updateBlocks(
                                    shown,
                                    (list) => {
                                      list[shownBlockIndex].children =
                                        list[shownBlockIndex].children || [];
                                      mutate(list[shownBlockIndex].children);
                                    },
                                    `bc:${shown}:${shownBlockIndex}`
                                  )
                                }
                              />
                            )}
                          </div>

                          {shownBlock && !(isCardBlock && !cardPart) && (
                            <div className="flex shrink-0 items-center gap-1 border-t border-slate-200 bg-white px-3 py-2">
                              <button
                                type="button"
                                onClick={() =>
                                  cardPart
                                    ? updateBlocks(shown, (list) => {
                                        const part = list[shownBlockIndex].children[selectedChild];
                                        part.hidden = !part.hidden;
                                      })
                                    : toggleBlockHidden(shown, shownBlockIndex)
                                }
                                className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-orange-600"
                              >
                                <EyeIcon hidden={!(cardPart || shownBlock).hidden} />
                                {(cardPart || shownBlock).hidden ? "Show" : "Hide"}
                              </button>

                              <span className="flex-1" />

                              {!cardPart && (
                                <button
                                  type="button"
                                  disabled={atTypeLimit}
                                  title={
                                    atTypeLimit ? "A section can have only one of these" : undefined
                                  }
                                  onClick={() => duplicateBlock(shown, shownBlockIndex)}
                                  className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-orange-600 disabled:opacity-30"
                                >
                                  <Copy
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                  />
                                  Duplicate
                                </button>
                              )}

                              {/* A section's required blocks (e.g. Product information) can be hidden, not deleted */}
                              {!shownSpec.required_blocks?.includes(shownBlock.type) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!cardPart) {
                                      removeBlock(shown, shownBlockIndex);
                                    } else if (
                                      window.confirm("Remove this block from every card?")
                                    ) {
                                      updateBlocks(shown, (list) =>
                                        list[shownBlockIndex].children.splice(selectedChild, 1)
                                      );
                                      setSelectedChild(null);
                                    }
                                  }}
                                  className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                                >
                                  <Trash2
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                  />
                                  {cardPart ? "Remove block" : "Delete"}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </aside>
                  </div>

                  {/* Preview */}
                  <main className="flex min-w-0 flex-1 flex-col px-5 pb-5 pt-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-slate-500">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`h-[7px] w-[7px] shrink-0 rounded-full ${editMode ? "bg-orange-600" : "bg-slate-400"}`}
                        />
                        <span className="min-w-0">
                          {previewError
                            ? `Preview not updated: ${previewError}`
                            : `${(page === "blog" || page === "article") && !blogPosts.length ? "Sample posts until you publish one. " : ""}${basePage(page) === "page" && !storePages.length ? "A sample page until you add one in Pages. " : ""}${
                                dirty
                                  ? editMode
                                    ? "Live preview. Changes save automatically. Click or drag sections here to edit them."
                                    : "Live preview. Changes save automatically. Turn on Edit mode to pick sections here."
                                  : editMode
                                    ? "Live preview. Click or drag sections here to edit them."
                                    : "Live preview. Turn on Edit mode to pick sections here."
                              }`}
                        </span>
                      </span>

                      {/* One control strip: Edit mode | preview size | Refresh */}
                      <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                        {/* Edit mode: On = clicking the preview selects sections; Off = the preview works like the store */}
                        <button
                          type="button"
                          aria-pressed={editMode}
                          onClick={() => setEditMode((on) => !on)}
                          title="Click sections in the preview to edit them"
                          className={`flex h-9 items-center gap-2 rounded-lg pl-3 pr-2 text-[13px] font-semibold transition-colors ${
                            editMode
                              ? "bg-[var(--color-charcoal-navy)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(17,24,39,0.14),0_4px_10px_-4px_rgba(17,24,39,0.22)]"
                              : "text-ink hover:bg-slate-100"
                          }`}
                        >
                          <MousePointer className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                          Edit mode
                          <span
                            aria-hidden="true"
                            className={`relative ml-1 h-5 w-9 rounded-full transition-colors ${editMode ? "bg-orange-600" : "bg-slate-300"}`}
                          >
                            <span
                              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-[left] duration-200 ease-out motion-reduce:transition-none ${editMode ? "left-[18px]" : "left-0.5"}`}
                            />
                          </span>
                          <span className="sr-only">{editMode ? "On" : "Off"}</span>
                        </button>

                        <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden="true" />

                        <div
                          className="flex h-9 items-center gap-0.5 rounded-lg bg-slate-100 p-0.5"
                          role="radiogroup"
                          aria-label="Preview size"
                        >
                          {[
                            ["desktop", "Desktop", Monitor],
                            ["mobile", "Mobile", Smartphone],
                          ].map(([id, name, DeviceIcon]) => (
                            <button
                              key={id}
                              type="button"
                              role="radio"
                              aria-checked={device === id}
                              onClick={() => setDevice(id)}
                              className={`flex h-full items-center gap-2 rounded-md px-3 text-[13px] font-semibold transition-colors ${
                                device === id
                                  ? "bg-[var(--color-charcoal-navy)] text-white"
                                  : "text-slate-500 hover:bg-white hover:text-ink"
                              }`}
                            >
                              <DeviceIcon
                                className="h-4 w-4"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                              {name}
                            </button>
                          ))}
                        </div>

                        <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden="true" />

                        <button
                          type="button"
                          className="flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold text-ink transition-colors hover:bg-slate-100"
                          onClick={() => setPreviewKey((k) => k + 1)}
                        >
                          <RotateCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          Refresh
                        </button>
                      </div>
                    </div>

                    {/* Every page: rendered from the unsaved layout, patched section by section as it changes */}
                    {previewHtml ? (
                      <iframe
                        key={previewKey}
                        ref={iframeRef}
                        title="Store preview"
                        srcDoc={previewHtml}
                        // Theme code is written by store owners: keep it off this origin
                        // Popups escape it so the real store (account actions) opens as a normal tab, like the store's own sandbox
                        sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
                        className={`mx-auto min-h-0 flex-1 rounded-xl bg-white shadow-lg ring-1 ring-ink/5 transition-[width] duration-200 ${
                          device === "mobile" ? "w-97.5 max-w-full" : "w-full"
                        } ${drag ? "pointer-events-none" : ""}`}
                      />
                    ) : (
                      <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-600">
                        Loading preview...
                      </div>
                    )}
                  </main>
                </div>
                {contextMenu && (
                  <div
                    role="menu"
                    style={{
                      left: Math.min(contextMenu.x, window.innerWidth - 168),
                      top: Math.min(contextMenu.y, window.innerHeight - 56),
                    }}
                    className="fixed z-50 w-40 rounded-md border border-slate-300 bg-white p-1 shadow-lg"
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const themeId = startParams.get("theme") || getEditingThemeId();
                        const query = new URLSearchParams({ file: contextMenu.file });
                        if (themeId) query.set("theme", themeId);
                        window.open(
                          `/editor-demo?${query.toString()}`,
                          "_blank",
                          "noopener,noreferrer"
                        );
                        setContextMenu(null);
                      }}
                      className="flex w-full items-center rounded-md px-3 py-2 text-left text-sm hover:bg-slate-100"
                    >
                      Edit code
                    </button>
                  </div>
                )}

                {/* This page has no AdminSidebar, so it mounts the assistant panel itself (once) */}
                <AssistantPanel />
              </div>
            </ThemeLinkContext.Provider>
          </UploadsContext.Provider>
        </BlogPostsContext.Provider>
      </StorePagesContext.Provider>
    </FontsContext.Provider>
  );
}

// The code editor saved the settings (`remote`) while edits made here since the last save (`base` ->
// `local`) were not saved yet: `remote` with those edits on top. Only the options, blocks and sections
// changed here win; everything else is the code editor's, so saving the result loses neither side.
function rebaseEdits(base, local, remote) {
  const changed = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  const merged = structuredClone(remote);

  for (const [key, value] of Object.entries(local.settings || {})) {
    if (changed(value, base.settings?.[key])) merged.settings[key] = value;
  }

  for (const [name, page] of Object.entries(local.templates || {})) {
    const was = base.templates?.[name] || { order: [], sections: {} };
    const into = (merged.templates[name] ||= { order: [], sections: {} });

    for (const id of Object.keys(was.sections)) {
      if (!(id in page.sections)) delete into.sections[id]; // removed here
    }
    for (const [id, section] of Object.entries(page.sections)) {
      const before = was.sections[id];
      if (!before) {
        into.sections[id] = section; // added here
      } else if (into.sections[id] && changed(section, before)) {
        const target = into.sections[id]; // a section the code editor removed stays removed
        for (const [key, value] of Object.entries(section)) {
          if (key === "settings") {
            for (const [option, v] of Object.entries(value || {})) {
              if (changed(v, before.settings?.[option]))
                target.settings = { ...target.settings, [option]: v };
            }
          } else if (changed(value, before[key])) {
            target[key] = value; // blocks, hidden, ...
          }
        }
      }
    }

    const order = changed(page.order, was.order)
      ? [...page.order, ...into.order.filter((id) => !page.order.includes(id))]
      : into.order;
    into.order = order.filter((id) => id in into.sections);
  }
  return merged;
}
// Why a catalog list couldn't be loaded, for the pickers
function catalogError(error, noun) {
  return error?.status === 403
    ? `Your role can't view ${noun}, so they can't be chosen here. Ask the store owner for access to ${noun}.`
    : `Couldn't load ${noun}: ${error?.message || "request failed"}.`;
}
