export const plainText = (html) =>
  (html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

// Lightweight, safe HTML sanitizer for descriptions
export function sanitizeHtml(html) {
  if (!html || typeof html !== "string") return "";
  if (typeof window === "undefined" || !window.DOMParser) return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  const DISALLOWED_TAGS = [
    "script",
    "style",
    "object",
    "embed",
    "applet",
    "form",
    "input",
    "textarea",
    "select",
    "button",
    "meta",
    "link",
    "base",
  ];

  const ALLOWED_IFRAME_HOSTS = [
    "www.youtube.com",
    "youtube.com",
    "www.youtube-nocookie.com",
    "player.vimeo.com",
  ];

  function clean(node) {
    const toRemove = [];
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const tag = child.tagName.toLowerCase();
        if (DISALLOWED_TAGS.includes(tag)) {
          toRemove.push(child);
          continue;
        }

        if (tag === "iframe") {
          try {
            const url = new URL(child.src, window.location.origin);
            if (
              !ALLOWED_IFRAME_HOSTS.some(
                (h) => url.hostname === h || url.hostname.endsWith("." + h)
              )
            ) {
              toRemove.push(child);
              continue;
            }
          } catch {
            toRemove.push(child);
            continue;
          }
        }

        // Strip inline on* handlers and dangerous protocols
        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value.trim().toLowerCase();
          if (name.startsWith("on")) {
            child.removeAttribute(attr.name);
          } else if (
            (name === "href" || name === "src") &&
            (val.startsWith("javascript:") ||
              val.startsWith("data:text/html") ||
              val.startsWith("vbscript:"))
          ) {
            child.removeAttribute(attr.name);
          }
        }

        clean(child);
      }
    }
    toRemove.forEach((el) => el.remove());
  }

  clean(doc.body);
  return doc.body.innerHTML;
}

// Convert video URL into responsive embed iframe or video tag
export function formatVideoEmbed(url) {
  if (!url) return null;
  const trimmed = url.trim();

  if (trimmed.startsWith("<iframe") && trimmed.endsWith("</iframe>")) {
    return `<div class="responsive-video my-3" style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;max-width:100%;border-radius:8px;">${trimmed}</div>`;
  }

  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i
  );
  // YouTube / Vimeo: only the tag and attributes the storefront keeps (src, title, width, height), because it
  // removes style and class. The page's own CSS sizes the frame, so the editor and the storefront match.
  if (ytMatch && ytMatch[1]) {
    const videoId = ytMatch[1];
    return `<p><iframe src="https://www.youtube.com/embed/${videoId}" width="560" height="315" title="YouTube video" allowfullscreen></iframe></p>`;
  }

  const vimeoMatch = trimmed.match(
    /vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/([^/]*)\/videos\/|album\/(\d+)\/video\/|)(\d+)/i
  );
  if (vimeoMatch && vimeoMatch[3]) {
    const videoId = vimeoMatch[3];
    return `<p><iframe src="https://player.vimeo.com/video/${videoId}" width="560" height="315" title="Vimeo video" allowfullscreen></iframe></p>`;
  }

  if (/\.(mp4|webm|ogg)($|\?)/i.test(trimmed)) {
    return `<video controls src="${trimmed}" style="max-width:100%;height:auto;border-radius:8px;margin:12px 0;"></video>`;
  }

  return `<div class="responsive-video my-3" style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;max-width:100%;border-radius:8px;"><iframe src="${trimmed}" frameborder="0" allowfullscreen style="position:absolute;top:0;left:0;width:100%;height:100%;border-radius:8px;"></iframe></div>`;
}

// Generate styled HTML table
export function generateTableHtml(rows = 3, cols = 3, hasHeader = true) {
  let html = `<table style="width: 100%; border-collapse: collapse; margin: 12px 0; border: 1px solid #cbd5e1;">`;
  if (hasHeader) {
    html += `<thead><tr>`;
    for (let c = 0; c < cols; c++) {
      html += `<th style="border: 1px solid #cbd5e1; padding: 8px 12px; background: #f8fafc; font-weight: 600; text-align: left;">Header ${c + 1}</th>`;
    }
    html += `</tr></thead>`;
  }
  html += `<tbody>`;
  const bodyRows = hasHeader ? Math.max(1, rows - 1) : rows;
  for (let r = 0; r < bodyRows; r++) {
    html += `<tr>`;
    for (let c = 0; c < cols; c++) {
      html += `<td style="border: 1px solid #cbd5e1; padding: 8px 12px; min-width: 50px;"><br></td>`;
    }
    html += `</tr>`;
  }
  html += `</tbody></table><p><br></p>`;
  return html;
}

// Give an existing table another size, keeping what is already typed in the cells that stay
export function resizeTable(table, rows, cols) {
  const sample = table.querySelector("td") || table.rows[0]?.cells[0];
  const cellStyle = sample ? sample.style.cssText : "";

  Array.from(table.rows).forEach((tr) => {
    while (tr.cells.length > cols) tr.deleteCell(tr.cells.length - 1);
    while (tr.cells.length < cols) {
      const model = tr.cells[tr.cells.length - 1];
      const isHead = model?.nodeName === "TH";
      const cell = document.createElement(isHead ? "th" : "td");
      cell.style.cssText = model ? model.style.cssText : cellStyle;
      cell.innerHTML = isHead ? `Header ${tr.cells.length + 1}` : "<br>";
      tr.appendChild(cell);
    }
  });

  while (table.rows.length > rows && table.rows.length > 1) {
    table.deleteRow(table.rows.length - 1);
  }
  while (table.rows.length < rows) {
    const tbody = table.tBodies[0] || table.appendChild(document.createElement("tbody"));
    const tr = tbody.insertRow();
    for (let c = 0; c < cols; c++) {
      const td = tr.insertCell();
      td.style.cssText = cellStyle;
      td.innerHTML = "<br>";
    }
  }
}

// Helper to inspect current table context around cursor
export function getTableContext(node) {
  let curr = node;
  while (curr && curr !== document.body) {
    if (curr.nodeName === "TD" || curr.nodeName === "TH") {
      const cell = curr;
      const row = cell.closest("tr");
      const table = cell.closest("table");
      return { cell, row, table };
    }
    curr = curr.parentNode;
  }
  return null;
}

// ---- "/" slash menu ----
// id is what runs; keys are extra words the typed text can match ("/h2", "/ul", "/youtube").
export const SLASH_ITEMS = [
  { id: "h2", name: "Heading 2", hint: "Large section heading", keys: "heading h2 title" },
  { id: "h3", name: "Heading 3", hint: "Smaller heading", keys: "heading h3 subtitle" },
  { id: "p", name: "Paragraph", hint: "Plain text", keys: "text p body" },
  { id: "image", name: "Image", hint: "Upload or link a picture", keys: "image img picture photo" },
  { id: "button", name: "Button", hint: "Text with a link", keys: "button cta link" },
  { id: "ul", name: "Bulleted list", hint: "List with bullets", keys: "bullets ul list unordered" },
  { id: "ol", name: "Numbered list", hint: "List with numbers", keys: "ol list ordered numbers" },
  { id: "quote", name: "Quote", hint: "Highlighted quotation", keys: "quote blockquote citation" },
  {
    id: "divider",
    name: "Divider",
    hint: "A horizontal line",
    keys: "divider hr line rule separator",
  },
  { id: "table", name: "Table", hint: "Rows and columns", keys: "table grid" },
  { id: "video", name: "Video", hint: "YouTube or Vimeo link", keys: "video youtube vimeo embed" },
  { id: "spacer", name: "Spacer", hint: "Empty space", keys: "spacer space gap blank" },
];

export function filterSlashItems(query) {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_ITEMS;
  return SLASH_ITEMS.filter(
    (item) =>
      item.name.toLowerCase().includes(q) || item.keys.split(" ").some((k) => k.startsWith(q))
  );
}

export const BLOCK_TAGS = new Set([
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "LI",
  "BLOCKQUOTE",
  "TD",
  "TH",
  "PRE",
]);

// The line (block element) a node is in, or the editor itself when text sits straight in it
export function blockOf(node, editor) {
  let n = node;
  while (n && n !== editor) {
    if (n.nodeType === 1 && BLOCK_TAGS.has(n.tagName)) return n;
    n = n.parentNode;
  }
  return editor;
}

// ---- Form controls in the content ----
// Inputs, textareas, selects and buttons that are part of the page content (a contact form) sit inside the page
// editor's own <form>, so the browser would check their `required` and submit them with Save. While they are in
// the editor they are cut loose from every form (form="..." pointing at nothing); the saved HTML gets its own
// markup back, byte for byte.
export const CONTROL_SELECTOR = "input,textarea,select,button,fieldset,output";
export const DETACHED = "data-tss-detached";

export function detachControls(root) {
  if (!root) return;
  root.querySelectorAll(CONTROL_SELECTOR).forEach((el) => {
    if (el.hasAttribute(DETACHED)) return;
    el.setAttribute(DETACHED, el.hasAttribute("form") ? `=${el.getAttribute("form")}` : "-");
    el.setAttribute("form", "tss-content-controls-detached");
  });
}

// The editor's content as it is saved: controls back to their original markup
export function readHtml(root) {
  if (!root) return "";
  if (!root.querySelector(`[${DETACHED}]`)) return root.innerHTML;
  const clone = root.cloneNode(true);
  clone.querySelectorAll(`[${DETACHED}]`).forEach((el) => {
    const original = el.getAttribute(DETACHED);
    if (original.startsWith("=")) el.setAttribute("form", original.slice(1));
    else el.removeAttribute("form");
    el.removeAttribute(DETACHED);
  });
  return clone.innerHTML;
}

// ---- Positions and inserted blocks ----
export const nodeLength = (n) => (n.nodeType === 3 ? n.data.length : n.childNodes.length);

// Child indexes from root down to node (survives the editor's HTML being rewritten into the same shape)
export function pathTo(node, root) {
  const path = [];
  let n = node;
  while (n && n !== root) {
    const p = n.parentNode;
    if (!p) return null;
    path.unshift(Array.prototype.indexOf.call(p.childNodes, n));
    n = p;
  }
  return n === root ? path : null;
}

export function nodeAtPath(root, path) {
  let n = root;
  for (const i of path || []) {
    n = n?.childNodes[i];
    if (!n) return null;
  }
  return n;
}

export const isBlank = (n) =>
  n.nodeType === 3 ? !n.data.replace(/[\s\u200b]/g, "") : n.nodeName === "BR";
export const onlyChild = (parent, el) =>
  Array.from(parent.childNodes).every((n) => n === el || isBlank(n));
// A layout box (column, card): blocks inside it can be moved like blocks in the editor itself
export const isLayoutBox = (n) => n.nodeName === "DIV" && !n.classList.contains("responsive-video");

export function blockKind(el) {
  switch (el.nodeName) {
    case "A":
      return el.classList.contains("button") ? "button" : null;
    case "IMG":
      return "image";
    case "IFRAME":
    case "VIDEO":
      return "video";
    case "TABLE":
      return "table";
    case "HR":
      return "divider";
    default:
      return null;
  }
}

// What moves with a block: its own line when it is alone on it (<p><a class="button"></p>), else the element
export function unitFor(el) {
  const p = el.parentNode;
  if (
    p &&
    (p.nodeName === "P" || (p.nodeName === "DIV" && p.classList.contains("responsive-video"))) &&
    onlyChild(p, el)
  ) {
    return p;
  }
  return el;
}

// The inserted block (button, image, video, table, divider) a node is in, if it sits on a line of its own
// in the editor or in a layout box
export function findBlock(node, editor) {
  let n = node && node.nodeType === 3 ? node.parentNode : node;
  while (n && n !== editor && editor.contains(n)) {
    if (blockKind(n)) {
      const c = unitFor(n).parentNode;
      if (c === editor || (c && isLayoutBox(c) && editor.contains(c))) return n;
    }
    n = n.parentNode;
  }
  return null;
}

// The line (child of the editor or of a layout box) a node is in: where a dragged block can land beside
export function lineAt(el, editor) {
  let n = el;
  while (n && n !== editor) {
    const p = n.parentNode;
    if (p === editor || (p && isLayoutBox(p) && editor.contains(p))) return n;
    n = p;
  }
  return null;
}

export const isLineEdge = (n) => !n || n.nodeName === "BR" || BLOCK_TAGS.has(n.nodeName);

// "/" opens the menu only at the start of an empty line, or after a space, with nothing after the cursor
export function slashAllowed(editor) {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !sel.isCollapsed) return false;
  const { startContainer: node, startOffset: offset } = sel.getRangeAt(0);
  if (!editor.contains(node)) return false;

  const block = blockOf(node, editor);
  if (block === editor) {
    // Text typed straight into the editor (no paragraph yet): judge by its own text node
    if (node === editor) return editor.textContent.trim() === "";
    if (node.nodeType !== 3) return false;
    const before = node.data.slice(0, offset);
    const startOk = before === "" ? isLineEdge(node.previousSibling) : /\s$/.test(before);
    return startOk && node.data.slice(offset) === "" && isLineEdge(node.nextSibling);
  }

  const head = document.createRange();
  head.setStart(block, 0);
  head.setEnd(node, offset);
  const tail = document.createRange();
  tail.setStart(node, offset);
  tail.setEnd(block, block.childNodes.length);
  const before = head.toString();
  return (before === "" || /\s$/.test(before)) && tail.toString() === "";
}

export const escapeHtml = (text) =>
  String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// The storefront keeps only class="button" on a link (its theme styles it); the inline style is for this editor
export const BUTTON_STYLE =
  "display:inline-block;padding:10px 20px;background:#111827;color:#ffffff;border-radius:6px;font-weight:600;text-decoration:none;";

export const PRESET_COLORS = [
  { name: "Default (Black)", color: "#111827" },
  { name: "Slate Gray", color: "#475569" },
  { name: "Muted Gray", color: "#94a3b8" },
  { name: "Ruby Red", color: "#dc2626" },
  { name: "Brand Orange", color: "#ea580c" },
  { name: "Warm Amber", color: "#d97706" },
  { name: "Emerald Green", color: "#16a34a" },
  { name: "Classic Blue", color: "#2563eb" },
  { name: "Indigo", color: "#4f46e5" },
  { name: "Royal Purple", color: "#9333ea" },
  { name: "Berry Pink", color: "#db2777" },
];
