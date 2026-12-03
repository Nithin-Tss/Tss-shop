import { useRef, useState } from "react";
import Icon from "@/components/Icons";
import {
  validateFile,
  readSheet,
  suggestMapping,
  IMPORT_FIELDS,
  formatFileSize,
} from "./AdminInventoryImportUtils";

// Reusable Import Modal
export function ImportModal({ onClose, onImportSuccess }) {
  const [file, setFile] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [mapping, setMapping] = useState({});
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const inputRef = useRef(null);

  const selectFile = (selected) => {
    if (!selected) return;
    const msg = validateFile(selected);
    setSheet(null);
    if (msg) {
      setFile(null);
      setError(msg);
    } else {
      setFile(selected);
      setError("");
    }
  };

  const handleContinue = async () => {
    if (!file || importing) return;
    setError("");
    try {
      const read = await readSheet(file);
      if (!read.headers.length || !read.rows.length) {
        setError("This file has no product rows.");
        return;
      }
      setSheet(read);
      setMapping(suggestMapping(read.headers));
    } catch {
      setError("We couldn't read this file. Check that it's a valid Excel or CSV file.");
    }
  };

  const handleImport = async () => {
    if (!sheet || importing) return;
    if (mapping.title === "" || mapping.title === undefined) {
      setError("Please select a column for Product Name.");
      return;
    }

    setImporting(true);
    setError("");

    try {
      const parsedItems = sheet.rows
        .map((cells, idx) => {
          const pick = (key) => {
            const col = mapping[key];
            if (col === "" || col === undefined) return "";
            return String(cells[col] ?? "").trim();
          };

          const title = pick("title");
          if (!title) return null;

          const sku = pick("sku");
          const availableStr = pick("available").replace(/[^0-9.-]/g, "");
          const unavailableStr = pick("unavailable").replace(/[^0-9.-]/g, "");
          const committedStr = pick("committed").replace(/[^0-9.-]/g, "");
          const incomingStr = pick("incoming").replace(/[^0-9.-]/g, "");

          return {
            id: `inv-${Date.now()}-${idx}`,
            title,
            sku: sku || `SKU-${idx + 1000}`,
            available: availableStr !== "" ? Number(availableStr) : 0,
            unavailable: unavailableStr !== "" ? Number(unavailableStr) : 0,
            committed: committedStr !== "" ? Number(committedStr) : 0,
            incoming: incomingStr !== "" ? Number(incomingStr) : 0,
          };
        })
        .filter(Boolean);

      if (!parsedItems.length) {
        setError("No valid products could be extracted from the file.");
        setImporting(false);
        return;
      }

      onImportSuccess(parsedItems);
      onClose();
    } catch (err) {
      setError(err?.message || "Failed to import items from file.");
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="import-modal-title" className="text-base font-semibold text-charcoal-navy">
            Import inventory
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 transition"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-5">
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              selectFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          {sheet ? (
            <div>
              <p className="text-sm text-slate-600 mb-3">
                Match columns in{" "}
                <span className="font-medium text-charcoal-navy">{file?.name}</span> to inventory
                fields. Found {sheet.rows.length} rows.
              </p>
              <div className="max-h-[46vh] space-y-2.5 overflow-y-auto pr-1">
                {IMPORT_FIELDS.map((field) => (
                  <label
                    key={field.key}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="text-charcoal-navy font-medium">
                      {field.label}
                      {field.required && <span className="text-red-500"> *</span>}
                    </span>
                    <select
                      value={mapping[field.key] ?? ""}
                      disabled={importing}
                      onChange={(e) => {
                        const col = e.target.value === "" ? "" : Number(e.target.value);
                        setMapping((prev) => ({ ...prev, [field.key]: col }));
                      }}
                      className="h-9 w-[55%] rounded-lg border border-slate-200 bg-white px-3 text-sm text-charcoal-navy outline-none focus:border-orange-600"
                    >
                      <option value="">Don&apos;t import</option>
                      {sheet.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h || `Column ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          ) : file ? (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-slate-700 border border-slate-200">
                <Icon name="file" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-charcoal-navy">{file.name}</p>
                <p className="text-xs text-slate-600">{formatFileSize(file.size)}</p>
              </div>
              <button
                type="button"
                onClick={() => setFile(null)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-white hover:text-orange-600 transition"
              >
                Remove
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                selectFile(e.dataTransfer.files?.[0]);
              }}
              className={`flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
                isDragging
                  ? "border-orange-600 bg-violet-100"
                  : error
                    ? "border-red-300 bg-red-50/20"
                    : "border-slate-200 bg-slate-50 hover:border-orange-600 hover:bg-white"
              }`}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white border border-slate-200 text-charcoal-navy shadow-2xs mb-2">
                <Icon name="upload" className="h-4.5 w-4.5" />
              </span>
              <p className="text-sm font-medium text-charcoal-navy">
                <span className="underline underline-offset-2">Click to browse</span> or drag and
                drop
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Excel (.xlsx, .xls) or CSV (.csv), up to 15MB
              </p>
            </button>
          )}

          {error && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            disabled={importing}
            onClick={sheet ? () => setSheet(null) : onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-charcoal-navy hover:bg-slate-100 transition"
          >
            {sheet ? "Back" : "Cancel"}
          </button>
          <button
            type="button"
            disabled={sheet ? importing : !file}
            onClick={sheet ? handleImport : handleContinue}
            className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600/90 transition disabled:opacity-50"
          >
            {importing ? "Importing..." : sheet ? "Import" : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
