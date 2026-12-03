const ALLOWED_EXTENSIONS = [".xlsx", ".xls", ".csv"];
const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15MB

export function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validateFile(file) {
  const name = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return "This file type isn't supported. Please choose an Excel (.xlsx, .xls) or CSV (.csv) file.";
  }
  if (file.size > MAX_FILE_SIZE) {
    return `This file is ${formatFileSize(file.size)}. The maximum file size is 15MB.`;
  }
  return "";
}

// First sheet of file as { headers: [string], rows: [[cell]] }
export async function readSheet(file) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const table = sheet
    ? XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", blankrows: false })
    : [];
  const headers = (table[0] || []).map((h) => String(h).trim());
  return { headers, rows: table.slice(1) };
}

// Columns that an imported file can feed
export const IMPORT_FIELDS = [
  {
    key: "title",
    label: "Product Name",
    required: true,
    aliases: [
      "product",
      "product name",
      "product title",
      "title",
      "name",
      "item",
      "item name",
      "description",
    ],
  },
  {
    key: "sku",
    label: "SKU",
    required: false,
    aliases: ["sku", "variant sku", "code", "barcode", "item code", "product code"],
  },
  {
    key: "available",
    label: "Available",
    required: false,
    aliases: [
      "available",
      "quantity",
      "qty",
      "stock",
      "inventory",
      "available quantity",
      "variant inventory qty",
    ],
  },
  {
    key: "unavailable",
    label: "Unavailable",
    required: false,
    aliases: ["unavailable", "not available", "hold", "damaged"],
  },
  {
    key: "committed",
    label: "Committed",
    required: false,
    aliases: ["committed", "reserved", "ordered"],
  },
  {
    key: "incoming",
    label: "Incoming",
    required: false,
    aliases: ["incoming", "on order", "in transit"],
  },
];

// Auto-match headers with field aliases
export function suggestMapping(headers) {
  const used = new Set();
  const mapping = {};
  IMPORT_FIELDS.forEach((field) => {
    const index = headers.findIndex(
      (h, i) => !used.has(i) && field.aliases.includes(h.toLowerCase().trim())
    );
    mapping[field.key] = index === -1 ? "" : index;
    if (index !== -1) used.add(index);
  });
  return mapping;
}
