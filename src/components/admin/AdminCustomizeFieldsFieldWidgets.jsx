import { useContext, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { IMAGE_TYPES, MAX_IMAGE_SIZE } from "@/pages/AdminCustomizeShared";
import { uploadThemeImage } from "@/lib/themeApi";
import { UploadsContext } from "./AdminCustomizeFieldsContexts";

export function EyeIcon({ hidden }) {
  return hidden ? (
    <EyeOff className="h-3.5 w-3.5" strokeWidth={1.8} />
  ) : (
    <Eye className="h-3.5 w-3.5" strokeWidth={1.8} />
  );
}

// Resize big images in the browser (max 1920px wide) and make a small copy for the instant preview
async function prepareImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const draw = (maxWidth, type, quality) =>
      new Promise((resolve) => {
        const scale = Math.min(1, maxWidth / img.naturalWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => resolve(blob), type, quality);
      });
    const needsResize = img.naturalWidth > 1920 || file.size > 1.5 * 1024 * 1024;
    const resized = needsResize ? await draw(1920, "image/webp", 0.86) : null;
    const small = await draw(1280, "image/webp", 0.8);
    const dataUrl = small
      ? await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(small);
        })
      : null;
    const blob = resized && resized.size < file.size ? resized : file;
    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ImageUpload({ value, onChange }) {
  const uploads = useContext(UploadsContext);

  const inputRef = useRef(null);

  const [progress, setProgress] = useState(null); // 0..1 while uploading

  const [localUrl, setLocalUrl] = useState(null);

  const [error, setError] = useState("");

  async function choose(file) {
    if (!file) return;

    if (!IMAGE_TYPES.includes(file.type)) {
      setError("Not a supported image. Use JPG, PNG or WEBP.");
      return;
    }

    setError("");
    setProgress(0);

    let prepared;
    try {
      prepared = await prepareImage(file);
    } catch {
      prepared = { blob: file, dataUrl: null };
    }

    if (prepared.blob.size > MAX_IMAGE_SIZE) {
      setProgress(null);
      setError("Image is too large. Maximum size is 2MB per image.");
      return;
    }

    // Show it straight away: a temporary address the preview swaps for the local copy
    const previous = value || "";
    const token = `https://pending.invalid/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.img`;
    setLocalUrl(prepared.dataUrl || URL.createObjectURL(prepared.blob));
    if (prepared.dataUrl) uploads?.registerPendingImage(token, prepared.dataUrl);
    onChange(token);

    uploads?.begin();
    const name =
      file.name.replace(/\.[^.]+$/, "") + (prepared.blob.type === "image/webp" ? ".webp" : "");
    const res = await uploadThemeImage(
      new File([prepared.blob], name || "image", { type: prepared.blob.type || file.type }),
      setProgress
    );
    uploads?.end();

    if (res.ok) {
      // Swap in the real address once it has loaded, so the picture never flickers
      const real = res.data.url;
      const probe = new Image();
      probe.onload = probe.onerror = () => setLocalUrl(null);
      probe.src = real;
      uploads?.replace(token, real);
    } else {
      setLocalUrl(null);
      setError(res.error);
      uploads?.replace(token, previous);
    }
    setProgress(null);
  }

  const shown = localUrl || (value && !value.startsWith("https://pending.invalid/") ? value : "");

  return (
    <div>
      {shown ? (
        <div className="relative overflow-hidden rounded-lg border border-slate-200">
          <img
            src={shown}
            alt=""
            loading="lazy"
            className="h-28 w-full object-contain bg-slate-50 p-2"
          />

          {progress !== null && (
            <div className="absolute inset-x-0 top-0 h-1 bg-black/10" aria-label="Uploading">
              <div
                className="h-full bg-orange-600 transition-[width] duration-150"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 bg-linear-to-t from-brand-navy-500/50 to-transparent p-1.5">
            {progress !== null && (
              <span className="mr-auto rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-medium text-white">
                Uploading {Math.round(progress * 100)}%
              </span>
            )}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={progress !== null}
              className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-charcoal-navy disabled:opacity-60"
            >
              Replace
            </button>

            <button
              type="button"
              onClick={() => onChange("")}
              disabled={progress !== null}
              className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-red-600 disabled:opacity-60"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            choose(e.dataTransfer.files?.[0]);
          }}
          className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-200 text-xs text-slate-600 hover:border-orange-600"
        >
          <span className="font-medium text-charcoal-navy">Upload image</span>
          JPG, PNG or WEBP, up to 2MB
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

// Pick items one by one (products or collections); the order picked is the order shown
export function ProductPicker({ value, products, max, noun = "products", error, onChange }) {
  const [query, setQuery] = useState("");

  const byId = Object.fromEntries(products.map((p) => [p.id, p]));

  const matches = products.filter(
    (p) => !value.includes(p.id) && p.title.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="rounded-lg border border-slate-200">
      {value.length > 0 && (
        <ul className="divide-y divide-slate-100 border-b border-slate-200">
          {value.map((id) => (
            <li key={id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {byId[id]?.title || "No longer available"}
              </span>

              <button
                type="button"
                onClick={() => onChange(value.filter((v) => v !== id))}
                className="text-xs text-slate-600 hover:text-red-600"
                aria-label={`Remove ${byId[id]?.title || "item"}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p className="px-3 py-2.5 text-xs text-red-600">{error}</p>
      ) : products.length === 0 ? (
        <p className="px-3 py-2.5 text-xs text-slate-600">
          Add {noun} first, then choose them here.
        </p>
      ) : value.length >= max ? (
        <p className="px-3 py-2.5 text-xs text-slate-600">You've chosen the maximum of {max}.</p>
      ) : (
        <div className="p-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${noun} to add`}
            className="h-9 w-full rounded-md border border-slate-200 px-2.5 text-sm outline-none focus:border-orange-600"
          />

          <ul className="mt-1 max-h-40 overflow-y-auto">
            {matches.slice(0, 50).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onChange([...value, p.id])}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-100"
                >
                  <span className="min-w-0 truncate">{p.title}</span>

                  {p.status !== "active" && (
                    <span className="shrink-0 text-[10px] uppercase text-slate-400">
                      {p.status}
                    </span>
                  )}
                </button>
              </li>
            ))}

            {matches.length === 0 && (
              <li className="px-2 py-1.5 text-xs text-slate-600">No matching {noun}.</li>
            )}
          </ul>
        </div>
      )}

      {value.some((id) => byId[id] && byId[id].status !== "active") && (
        <p className="border-t border-slate-200 px-3 py-2 text-xs text-slate-600">
          Only active products appear on your store.
        </p>
      )}
    </div>
  );
}
