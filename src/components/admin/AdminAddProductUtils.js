export const NAVY = "#111827";
export const PRODUCTS_URL = "/admin/online-store/products";

export const inputClass =
  "w-full h-11 rounded-[10px] border border-slate-300 bg-white px-3.5 text-[14px] leading-5 text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10";

// Photos: JPG, PNG or WEBP, up to 2MB each
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
export const MAX_PHOTO_SIZE = 2 * 1024 * 1024;

// Returns why a photo can't be added, or "" when it's fine
export function photoError(file) {
  // Some browsers leave file.type empty, so fall back to the extension
  const isAllowedType = file.type
    ? PHOTO_TYPES.includes(file.type)
    : PHOTO_EXTENSIONS.test(file.name);
  if (!isAllowedType) return "Not a supported image. Use JPG, PNG or WEBP.";
  if (file.size > MAX_PHOTO_SIZE) return "Image is too large. Maximum size is 2MB per image.";
  return "";
}

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function calculateAspectRatio(width, height) {
  if (!width || !height) return "";
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(width, height);
  const w = width / d;
  const h = height / d;
  const ratio = width / height;

  const standards = [
    { label: "1:1", val: 1 },
    { label: "4:5", val: 4 / 5 },
    { label: "5:4", val: 5 / 4 },
    { label: "3:4", val: 3 / 4 },
    { label: "4:3", val: 4 / 3 },
    { label: "2:3", val: 2 / 3 },
    { label: "3:2", val: 3 / 2 },
    { label: "16:9", val: 16 / 9 },
    { label: "9:16", val: 9 / 16 },
    { label: "2:1", val: 2 / 1 },
  ];
  const standard = standards.find((s) => Math.abs(s.val - ratio) < 0.02);
  if (standard) return standard.label;

  if (w <= 20 && h <= 20) return `${w}:${h}`;
  return `${ratio.toFixed(2)}:1`;
}

export function getImageFormat(file, url, name) {
  if (file?.type) {
    const subtype = file.type.split("/")[1];
    if (subtype) return subtype.toUpperCase().replace("JPEG", "JPG");
  }
  const target = name || url || "";
  const extMatch = target
    .split("?")[0]
    .split("#")[0]
    .match(/\.([a-zA-Z0-9]+)$/);
  if (extMatch && extMatch[1]) {
    const ext = extMatch[1].toUpperCase();
    return ext === "JPEG" ? "JPG" : ext;
  }
  return "IMAGE";
}

export function getFilenameFromUrl(url) {
  if (!url) return "";
  try {
    const cleanUrl = url.split("?")[0].split("#")[0];
    const parts = cleanUrl.split("/");
    const name = parts[parts.length - 1];
    return decodeURIComponent(name) || "image";
  } catch {
    return "image";
  }
}
export const slugify = (text) =>
  (text || "")
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

// What the owner types in "URL handle": lower case, dashes for anything else
export const cleanHandle = (text) =>
  text
    .replace(/^products\/?/, "")
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-");

// Product.status values, and how they read in the top bar and the Visibility card
export const STATUSES = [
  {
    value: "active",
    label: "Active",
    text: "Shoppers can find and buy it",
    badge: "bg-emerald-100 text-emerald-800",
  },
  {
    value: "draft",
    label: "Draft",
    text: "Only you can see it",
    badge: "bg-slate-100 text-slate-600",
  },
  {
    value: "archived",
    label: "Archived",
    text: "Hidden and kept for your records",
    badge: "bg-amber-100 text-amber-800",
  },
];

// Product.theme_template values
export const PAGE_LAYOUTS = [
  { value: "default", label: "Default product page" },
  { value: "featured", label: "Featured product" },
  { value: "minimal", label: "Minimal" },
];

export const TARGET_SALES_CHANNELS = [
  { name: "Online Store", type: "online" },
  { name: "Point of Sale", type: "pos" },
  { name: "Shop", type: "shop" },
];

// Lists from the API come back either as an array or as { results }
export const listOf = (res) =>
  Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.results) ? res.data.results : [];

// Categories in dropdown order: each top-level category followed by its subcategories
export function categoryOptions(categories) {
  const byParent = {};
  categories.forEach((c) => (byParent[c.parent || "root"] ||= []).push(c));
  Object.values(byParent).forEach((list) => list.sort((a, b) => a.name.localeCompare(b.name)));

  const rows = [];
  const walk = (parentId, depth) =>
    (byParent[parentId] || []).forEach((c) => {
      rows.push({ id: c.id, label: `${"   ".repeat(depth)}${depth ? "↳ " : ""}${c.name}` });
      if (depth < 4) walk(c.id, depth + 1);
    });
  walk("root", 0);
  return rows;
}
