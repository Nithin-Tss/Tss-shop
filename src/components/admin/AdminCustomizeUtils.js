import {
  Image as ImageIcon,
  Sliders,
  LayoutGrid,
  Layers,
  AlignLeft,
  LayoutTemplate,
  Tag,
  ShoppingBag,
} from "lucide-react";

export const PAGE_LABELS = {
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
export const BLOCK_SNIPPETS = {
  cart: "snippets/cart.liquid",
  wishlist: "snippets/wishlist.liquid",
};

// The code file behind a section, or one of its blocks, in the preview
export function getCodeFileFor(section, blockIndex, page) {
  const blockType = Number.isInteger(blockIndex) ? section?.blocks?.[blockIndex]?.type : null;
  if (blockType && BLOCK_SNIPPETS[blockType]) return BLOCK_SNIPPETS[blockType];
  // A custom section has no file of its own: it lives in the page template
  if (section?.type === "custom") return getTemplateFileForPage(page);
  return `sections/${section.type}.liquid`;
}

// Alternate page templates are "page.<name>" (templates/page.<name>.liquid), edited like Page
export const PAGE_TEMPLATE_KEY = /^page\.[a-z0-9]+(-[a-z0-9]+)*$/;
export const isPageKey = (key) => key in PAGE_LABELS || PAGE_TEMPLATE_KEY.test(key || "");

// A block / part index from the address (?block=2), or null when absent or not a number
export const indexParam = (value) => (/^\d+$/.test(value || "") ? Number(value) : null);
export const basePage = (key) => String(key || "").split(".")[0];
export const pageLabel = (key) =>
  PAGE_LABELS[key] ||
  (PAGE_TEMPLATE_KEY.test(key || "")
    ? `Page: ${key
        .slice(5)
        .replace(/-/g, " ")
        .replace(/^./, (c) => c.toUpperCase())}`
    : key);

// Each page's own main section: selected when a store link opens that page in the preview
export const MAIN_SECTION = {
  product: "main-product",
  collection: "main-collection",
  blog: "main-blog",
  article: "main-article",
  page: "main-page",
  checkout: "main-checkout",
  cart: "main-cart",
};

export const NEW_TEMPLATE = "__new_template__";
// The login page has no sections: it is the code file templates/login.liquid, shared by every theme
export const LOGIN_PAGE = "__login_page__";
export const REGISTER_PAGE = "__register_page__";
// The signed-in account page (templates/account.liquid), previewed with sample customer data
export const ACCOUNT_PAGE = "__account_page__";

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

export const newSectionId = (type) => `${type}-${Math.random().toString(36).slice(2, 6)}`;

export const MAX_SECTIONS = 25;

// Synced sections (the header and the footer): their options live in the schema of
// sections/<name>.liquid, and a change here is written into that file (and the other way
// round). Which ones a theme has comes from the server; their values are kept in
// data.sections[name] as { type: name, settings, blocks }. They are on every page.
export const isSynced = (d, id) => Boolean(id && d?.sections?.[id]);

export const syncedNames = (d) => Object.keys(d?.sections || {});

// The section `id` of a page, or a synced section
export function sectionIn(d, page, id) {
  return isSynced(d, id) ? d.sections[id] : d.templates[page]?.sections[id];
}

export const syncedJson = (d, name) => JSON.stringify(d?.sections?.[name] ?? null);

// A page's sections as its synced template file lists them (id, type, hidden, in order)
export function templateLines(template) {
  return JSON.stringify(
    (template?.order || []).map((id) => [
      id,
      template.sections[id]?.type,
      Boolean(template.sections[id]?.hidden),
    ])
  );
}

// What the server stores for a synced section: its settings and blocks
export function syncedForSave(section) {
  return { settings: section.settings, blocks: section.blocks };
}

export const SECTION_ICONS = {
  hero: ImageIcon,
  slideshow: Sliders,
  "product-grid": LayoutGrid,
  "product-carousel": Layers,
  "rich-text": AlignLeft,
  custom: LayoutTemplate,
  "main-product": Tag,
  "main-collection": ShoppingBag,
};

// The code editor saved the settings (`remote`) while edits made here since the last save (`base` ->
// `local`) were not saved yet: `remote` with those edits on top. Only the options, blocks and sections
// changed here win; everything else is the code editor's, so saving the result loses neither side.
export function rebaseEdits(base, local, remote) {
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
export function catalogError(error, noun) {
  return error?.status === 403
    ? `Your role can't view ${noun}, so they can't be chosen here. Ask the store owner for access to ${noun}.`
    : `Couldn't load ${noun}: ${error?.message || "request failed"}.`;
}
