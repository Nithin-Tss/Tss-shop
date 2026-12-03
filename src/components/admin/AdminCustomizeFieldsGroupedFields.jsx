import { memo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { collectionLabel } from "@/components/LinkField";
import { inputClass, smallButton, iconButton } from "@/pages/AdminCustomizeShared";
import { ThemeLink } from "./AdminCustomizeFieldsContexts";
import {
  useOptionHandlers,
  ALIGN_ICONS,
  FontFallback,
  FontPicker,
  FontSizeInput,
} from "./AdminCustomizeFieldsFontFields";
import { LinkPicker, MenuLinksEditor, MenuPicker } from "./AdminCustomizeFieldsLinkMenuFields";
import { SocialLinksEditor } from "./AdminCustomizeFieldsSocialFields";
import {
  ResetToTheme,
  ContrastWarning,
  HexInput,
  isShown,
  optionLabel,
} from "./AdminCustomizeFieldsThemeHelpers";
import { ImageUpload, ProductPicker } from "./AdminCustomizeFieldsFieldWidgets";
import { RichTextEditor } from "./AdminCustomizeFieldsInlineRichTextEditor";

export function GroupedFields({
  fields,
  values,
  groups,
  collections,
  products,
  catalogErrors,
  onChange,
  extra,
  initialOpen = "content",
  resetAny = false,
  exclusive = false,
}) {
  // exclusive (Theme settings): at most one group open; initialOpen null starts them all closed
  const [open, setOpen] = useState(initialOpen ? { [initialOpen]: true } : {});

  const toggle = (id) =>
    setOpen((current) =>
      exclusive ? (current[id] ? {} : { [id]: true }) : { ...current, [id]: !current[id] }
    );

  const handlerFor = useOptionHandlers(onChange);

  const visible = Object.entries(fields).filter(([, spec]) => isShown(spec, values));

  return (
    <div className="-mx-4">
      {groups.map((group) => {
        const entries = visible.filter(([, spec]) => (spec.group || "content") === group.id);

        const hasExtra = group.id === "content" && extra;

        if (!entries.length && !hasExtra) return null;

        const isOpen = Boolean(open[group.id]);

        return (
          <section key={group.id} className="border-b border-slate-100 last:border-b-0">
            <button
              type="button"
              onClick={() => toggle(group.id)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-charcoal-navy hover:bg-slate-100"
              aria-expanded={isOpen}
              aria-controls={`group-${group.id}`}
            >
              {group.label}

              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                strokeWidth={1.8}
              />
            </button>

            {isOpen && (
              <div id={`group-${group.id}`} className="grid gap-4 px-4 pb-5 pt-1">
                {entries.map(([key, spec]) => (
                  <div key={key}>
                    <Field
                      spec={spec}
                      value={values[key]}
                      collections={collections}
                      products={products}
                      catalogErrors={catalogErrors}
                      onChange={handlerFor(key)}
                    />
                    <ContrastWarning spec={spec} values={values} />
                    <ResetToTheme
                      spec={spec}
                      value={values[key]}
                      onChange={handlerFor(key)}
                      any={resetAny}
                    />
                  </div>
                ))}

                {hasExtra && extra}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function Help({ spec }) {
  return (
    <>
      {spec.help ? (
        <span className="mt-1 block text-[11px] leading-snug text-slate-400">{spec.help}</span>
      ) : null}
      <ThemeLink link={spec.link} />
    </>
  );
}

// The product card's elements (Theme settings > Product cards): on/off and order. Saved as "image,-vendor,title,...":
// "-" marks an element that is off. Empty keeps each section's own card.
const CARD_ELEMENT_LABELS = {
  image: "Image",
  vendor: "Vendor",
  title: "Title",
  rating: "Rating",
  price: "Price",
  stock: "Stock status",
  button: "Button (Add to cart / View)",
  wishlist: "Wishlist heart",
};
const CARD_ELEMENTS_START = "image,-vendor,title,-rating,price,-stock,-button,-wishlist";

function CardElementsField({ spec, value, onChange }) {
  const [dragFrom, setDragFrom] = useState(null);
  const own = Boolean(value);
  const rows = (value || CARD_ELEMENTS_START)
    .split(",")
    .filter(Boolean)
    .map((part) => ({ id: part.replace(/^-/, ""), on: !part.startsWith("-") }));
  const write = (list) => onChange(list.map((r) => (r.on ? "" : "-") + r.id).join(","));
  const move = (from, to) => {
    if (from === null || to < 0 || to >= rows.length || from === to) return;
    const next = rows.slice();
    next.splice(to, 0, next.splice(from, 1)[0]);
    write(next);
  };

  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-violet-600">{spec.label}</span>
      {!own && (
        <p className="mb-2 rounded-md bg-slate-50 px-2 py-1.5 text-[11px] text-slate-500">
          Each section shows its own card now. Change anything below to use one card for the whole
          store.
        </p>
      )}
      <ul className="grid gap-1">
        {rows.map((row, i) => (
          <li
            key={row.id}
            draggable
            onDragStart={() => setDragFrom(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              move(dragFrom, i);
              setDragFrom(null);
            }}
            onDragEnd={() => setDragFrom(null)}
            className={`flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm ${
              dragFrom === i ? "opacity-40" : ""
            } ${own && !row.on ? "text-slate-400" : ""}`}
          >
            <span
              aria-hidden="true"
              className="cursor-grab select-none text-slate-400"
              title="Drag to reorder"
            >
              &#8942;&#8942;
            </span>
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={row.on}
                onChange={(e) =>
                  write(rows.map((r, j) => (j === i ? { ...r, on: e.target.checked } : r)))
                }
                className="accent-orange-600"
              />
              <span className="truncate">{CARD_ELEMENT_LABELS[row.id] || row.id}</span>
            </label>
            <button
              type="button"
              className={iconButton}
              disabled={i === 0}
              onClick={() => move(i, i - 1)}
              aria-label={`Move ${CARD_ELEMENT_LABELS[row.id]} up`}
            >
              &uarr;
            </button>
            <button
              type="button"
              className={iconButton}
              disabled={i === rows.length - 1}
              onClick={() => move(i, i + 1)}
              aria-label={`Move ${CARD_ELEMENT_LABELS[row.id]} down`}
            >
              &darr;
            </button>
          </li>
        ))}
      </ul>
      {own && (
        <button type="button" className={`${smallButton} mt-2`} onClick={() => onChange("")}>
          Use each section's own card
        </button>
      )}
      <Help spec={spec} />
    </div>
  );
}

export const Field = memo(function Field({
  spec,
  value,
  collections,
  products = [],
  catalogErrors = {},
  onChange,
}) {
  const label = (
    <span className="mb-1 block text-xs font-medium text-violet-600">{spec.label}</span>
  );

  switch (spec.type) {
    case "checkbox":
      return (
        <div>
          <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
            <span>{spec.label}</span>

            <span className="relative inline-flex shrink-0">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={Boolean(value)}
                onChange={(e) => onChange(e.target.checked)}
              />
              <span className="h-5 w-9 rounded-full bg-slate-300 transition-colors peer-checked:bg-orange-600 peer-focus-visible:ring-2 peer-focus-visible:ring-ink/30" />
              <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
            </span>
          </label>

          <Help spec={spec} />
        </div>
      );

    case "range":
      if (spec.box) {
        const clamp = (n) => Math.min(spec.max, Math.max(spec.min, Math.round(n)));
        return (
          <div>
            {label}

            <div className="flex items-center gap-2">
              <input
                type="range"
                min={spec.min}
                max={spec.max}
                step={spec.step || 1}
                value={value}
                onChange={(e) => onChange(Number(e.target.value))}
                aria-label={spec.label}
                className="min-w-0 flex-1 accent-orange-600"
              />

              <div className="flex h-8 w-20 shrink-0 items-center overflow-hidden rounded-lg border border-slate-200 bg-white focus-within:border-orange-600">
                <input
                  type="number"
                  min={spec.min}
                  max={spec.max}
                  value={value}
                  aria-label={`${spec.label} (${spec.unit || "number"})`}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (e.target.value !== "" && !Number.isNaN(n)) onChange(clamp(n));
                  }}
                  className="h-full min-w-0 flex-1 px-2 text-sm outline-none"
                />
                {spec.unit && (
                  <span className="border-l border-slate-200 bg-slate-100 px-1.5 text-xs leading-8 text-slate-600">
                    {spec.unit}
                  </span>
                )}
              </div>
            </div>

            <Help spec={spec} />
          </div>
        );
      }

      return (
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-xs font-medium text-violet-600">
            {spec.label}
            <span className="tabular-nums text-slate-600">
              {value}
              {spec.unit || ""}
            </span>
          </span>

          <input
            type="range"
            min={spec.min}
            max={spec.max}
            step={spec.step || 1}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="w-full accent-orange-600"
          />

          <Help spec={spec} />
        </label>
      );

    case "number":
      return (
        <label className="block">
          {label}

          <div className="flex h-10 items-center overflow-hidden rounded-lg border border-slate-200 bg-white focus-within:border-orange-600">
            <input
              type="number"
              min={spec.min}
              max={spec.max}
              value={value}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (e.target.value !== "" && !Number.isNaN(n)) onChange(Math.round(n));
              }}
              onBlur={(e) =>
                onChange(
                  Math.min(
                    spec.max,
                    Math.max(spec.min, Math.round(Number(e.target.value) || spec.min))
                  )
                )
              }
              className="h-full min-w-0 flex-1 px-3 text-sm outline-none"
            />
            {spec.unit && (
              <span className="border-l border-slate-200 bg-slate-100 px-3 text-xs leading-10 text-slate-600">
                {spec.unit}
              </span>
            )}
          </div>

          <Help spec={spec} />
        </label>
      );

    case "select":
      if (spec.ui === "icons") {
        return (
          <div>
            {label}

            <div
              className="flex w-fit rounded-lg border border-slate-200 bg-slate-100 p-0.5"
              role="radiogroup"
              aria-label={spec.label}
            >
              {spec.options
                .filter((o) => ALIGN_ICONS[o])
                .map((o) => {
                  const AlignComp = ALIGN_ICONS[o];
                  return (
                    <button
                      key={o}
                      type="button"
                      role="radio"
                      aria-checked={value === o}
                      aria-label={`${spec.label}: ${o}`}
                      title={o.charAt(0).toUpperCase() + o.slice(1)}
                      onClick={() => onChange(o)}
                      className={`flex h-8 w-10 items-center justify-center rounded-md transition-colors ${
                        value === o
                          ? "bg-white text-charcoal-navy shadow-sm"
                          : "text-slate-500 hover:text-orange-600"
                      }`}
                    >
                      <AlignComp className="h-4 w-4" strokeWidth={1.8} />
                    </button>
                  );
                })}
            </div>

            <Help spec={spec} />
          </div>
        );
      }

      if (spec.ui === "segmented") {
        return (
          <div>
            {label}

            <div
              className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
              role="radiogroup"
              aria-label={spec.label}
            >
              {spec.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  role="radio"
                  aria-checked={value === o}
                  onClick={() => onChange(o)}
                  className={`min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    value === o
                      ? "bg-white text-charcoal-navy shadow-sm"
                      : "text-slate-600 hover:text-orange-600"
                  }`}
                >
                  {optionLabel(spec, o)}
                </button>
              ))}
            </div>

            <Help spec={spec} />
          </div>
        );
      }

      return (
        <label className="block">
          {label}

          <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
            {spec.options.map((o) => (
              <option key={o} value={o}>
                {optionLabel(spec, o)}
              </option>
            ))}
          </select>

          <Help spec={spec} />
        </label>
      );

    case "color":
      return (
        <label className="block">
          {label}

          <div className="flex items-center gap-2">
            <input
              type="color"
              value={value}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
              className="h-10 w-12 rounded border border-slate-200"
              aria-label={spec.label}
            />

            <HexInput value={value} onChange={onChange} label={spec.label} />
          </div>

          <Help spec={spec} />
        </label>
      );

    case "color_optional":
      return (
        <div>
          {label}

          <div className="flex items-center gap-2">
            <input
              type="color"
              value={value || "#FFFFFF"}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
              className={`h-10 w-12 rounded border border-slate-200 ${value ? "" : "opacity-40"}`}
              aria-label={spec.label}
            />

            <HexInput value={value} onChange={onChange} label={spec.label} />

            <span className="flex-1" />

            <button
              type="button"
              disabled={!value}
              onClick={() => onChange("")}
              className="rounded-md border border-slate-200 px-2 py-1 text-xs text-violet-600 hover:border-orange-600 disabled:opacity-40"
            >
              {spec.palette ? "Use palette" : "None"}
            </button>
          </div>

          {/* Whether this element follows the palette or has its own colour */}
          {spec.palette && (
            <p className="mt-1 text-xs text-slate-600" data-testid="color-source">
              {value ? "Own colour" : `Follows the palette (${spec.palette})`}
            </p>
          )}

          <Help spec={spec} />
        </div>
      );

    case "font":
      return (
        <div>
          {label}

          <FontPicker
            value={value || ""}
            allowTheme={Boolean(spec.theme_default || spec.allow_empty)}
            onChange={onChange}
            label={spec.label}
          />

          <FontFallback value={value} />

          <Help spec={spec} />
        </div>
      );

    case "font_size":
      return (
        <div>
          {label}

          <FontSizeInput spec={spec} value={value} onChange={onChange} />

          <Help spec={spec} />
        </div>
      );

    case "url":
      return (
        <div>
          {label}

          <LinkPicker
            value={value || ""}
            collections={collections}
            products={products}
            onChange={onChange}
            label={spec.label}
          />

          <Help spec={spec} />
        </div>
      );

    case "collection":
      return (
        <label className="block">
          {label}

          <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">{spec.empty_label || "Newest products"}</option>

            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {collectionLabel(c)}
                {c.status === "draft" ? " (Draft, hidden on store)" : ""}
              </option>
            ))}
          </select>

          {catalogErrors.collections && (
            <p className="mt-1 text-xs text-red-600">{catalogErrors.collections}</p>
          )}

          <Help spec={spec} />
        </label>
      );

    case "image":
    case "image_picker":
      return (
        <div>
          {label}

          <ImageUpload value={value} onChange={onChange} />

          <Help spec={spec} />
        </div>
      );

    case "products":
      return (
        <div>
          {label}

          <ProductPicker
            value={value || []}
            products={products}
            max={spec.max || 24}
            error={catalogErrors.products}
            onChange={onChange}
          />

          <Help spec={spec} />
        </div>
      );

    case "collections":
      return (
        <div>
          {label}

          <ProductPicker
            value={value || []}
            products={collections.map((c) => ({
              id: c.id,
              title: collectionLabel(c),
              status: c.status || "active",
            }))}
            max={spec.max || 12}
            noun="collections"
            error={catalogErrors.collections}
            onChange={onChange}
          />
        </div>
      );

    case "richtext":
      return (
        <div>
          {label}

          <RichTextEditor value={value || ""} onChange={onChange} />

          <Help spec={spec} />
        </div>
      );

    case "embed":
      return (
        <label className="block">
          {label}

          <textarea
            rows={6}
            value={value}
            spellCheck={false}
            placeholder='<iframe src="https://www.google.com/maps/embed?..."></iframe>'
            onChange={(e) => onChange(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-orange-600"
          />

          <span className="mt-1 block text-[11px] leading-snug text-slate-600">
            Scripts and unsafe code are removed when you save. Embeds work from Google Maps, Google
            Forms, Spotify, SoundCloud and Calendly.
          </span>
        </label>
      );

    case "menu":
      return (
        <div>
          {label}

          <MenuLinksEditor
            value={value || ""}
            collections={collections}
            products={products}
            onChange={onChange}
            label={spec.label}
          />

          <Help spec={spec} />
        </div>
      );

    case "menu_ref":
      return (
        <div>
          {label}

          <MenuPicker value={value || ""} onChange={onChange} label={spec.label} />

          <Help spec={spec} />
        </div>
      );

    case "social":
      return (
        <div>
          {label}

          <SocialLinksEditor value={value || ""} onChange={onChange} label={spec.label} />

          <Help spec={spec} />
        </div>
      );

    case "css":
      // Custom CSS: checked by the server (no <, @import, scripts or http:// links) when it is saved
      return (
        <label className="block">
          {label}

          <textarea
            rows={6}
            value={value}
            maxLength={spec.max}
            spellCheck={false}
            placeholder=".product-card__title { letter-spacing: .02em; }"
            onChange={(e) => onChange(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-orange-600"
          />

          <p className="text-right text-xs text-slate-400">
            {(value || "").length} / {spec.max}
          </p>

          <Help spec={spec} />
        </label>
      );

    case "card_elements":
      return <CardElementsField spec={spec} value={value} onChange={onChange} />;

    case "textarea":
      return (
        <label className="block">
          {label}

          <textarea
            rows={3}
            value={value}
            spellCheck
            onChange={(e) => onChange(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-600"
          />

          <Help spec={spec} />
        </label>
      );

    default:
      // text, url, anchor (section ID), css_class
      return (
        <label className="block">
          {label}

          <input
            className={`${inputClass}${spec.readonly ? " cursor-not-allowed bg-slate-50 text-slate-500" : ""}`}
            value={spec.readonly && value === spec.default ? "Automatic (store currency)" : value}
            readOnly={spec.readonly}
            disabled={spec.readonly}
            placeholder={
              spec.type === "url"
                ? "/collections/all"
                : spec.type === "anchor"
                  ? "e.g. our-story"
                  : ""
            }
            onChange={(e) => onChange(e.target.value)}
          />

          <Help spec={spec} />
        </label>
      );
  }
});
