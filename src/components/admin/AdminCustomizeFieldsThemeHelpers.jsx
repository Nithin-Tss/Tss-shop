import { useState } from "react";

export function isOverridden(spec, value, any = false) {
  return (
    (any || spec.theme_default) &&
    JSON.stringify(value ?? spec.default) !== JSON.stringify(spec.default)
  );
}

export function ResetToTheme({ spec, value, onChange, any = false }) {
  if (!isOverridden(spec, value, any)) return null;

  return (
    <button
      type="button"
      onClick={() => onChange(structuredClone(spec.default))}
      className="mt-1 text-[11px] font-medium text-violet-600 underline-offset-2 hover:underline"
    >
      {spec.theme_default ? "Reset to theme default" : "Reset to default"}
    </button>
  );
}

// "contrast": [[keys...], [keys...]]: the first key with a value on each side is compared
export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const HEX = /^#[0-9a-f]{6}$/i;

export function ContrastWarning({ spec, values }) {
  if (!spec.contrast) return null;
  const [a, b] = spec.contrast.map((keys) =>
    keys.map((k) => values[k]).find((v) => HEX.test(v || ""))
  );
  if (!a || !b) return null;
  const ratio = contrastRatio(a, b);
  if (ratio >= 4.5) return null;
  return (
    <p role="status" className="mt-1 text-[11px] font-medium leading-snug text-[#B08D57]">
      Low contrast ({ratio.toFixed(1)}:1). Text may be hard to read; aim for at least 4.5:1.
    </p>
  );
}

// Hex text box beside a colour picker: changes only when a full #RRGGBB is typed
export function HexInput({ value, onChange, label }) {
  const [text, setText] = useState(value || "");
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setText(value || "");
  }
  const invalid = text !== "" && !HEX.test(text);
  return (
    <input
      type="text"
      value={text}
      maxLength={7}
      spellCheck={false}
      aria-label={`${label} hex code`}
      aria-invalid={invalid}
      placeholder="None"
      onChange={(e) => {
        const next = e.target.value.trim();
        setText(next);
        if (HEX.test(next)) onChange(next.toUpperCase());
      }}
      onBlur={() => setText(value || "")}
      className={`h-10 w-24 rounded-lg border px-2 text-sm tabular-nums uppercase ${
        invalid ? "border-[#B08D57]" : "border-slate-200"
      }`}
    />
  );
}

// An option with "show_if" only appears when the other options match ("*" = has any value)
export function isShown(spec, values) {
  if (!spec.show_if) return true;
  return Object.entries(spec.show_if).every(([key, expected]) =>
    expected === "*"
      ? Boolean(values[key])
      : Array.isArray(expected)
        ? expected.includes(values[key])
        : values[key] === expected
  );
}

export const optionLabel = (spec, option) =>
  spec.labels?.[option] || option.charAt(0).toUpperCase() + option.slice(1).replace(/[-_]/g, " ");
