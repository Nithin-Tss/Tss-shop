import { useEffect, useRef, useState } from "react";
import { inputClass } from "@/pages/AdminCustomizeShared";
import Icon from "@/components/Icons";

export const SOCIAL_NETWORKS = [
  ["facebook", "Facebook"],
  ["instagram", "Instagram"],
  ["youtube", "YouTube"],
  ["tiktok", "TikTok"],
  ["x", "X"],
  ["threads", "Threads"],
  ["linkedin", "LinkedIn"],
  ["pinterest", "Pinterest"],
  ["snapchat", "Snapchat"],
  ["whatsapp", "WhatsApp"],
  ["telegram", "Telegram"],
  ["bluesky", "Bluesky"],
  ["custom", "Custom"],
];

// One "network | link | label | icon image" line per social link, which is what the theme reads
export function parseSocialLines(text) {
  return String(text || "")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const [network = "", url = "", label = "", icon = ""] = line.split("|").map((p) => p.trim());
      const known = SOCIAL_NETWORKS.some(([id]) => id === network.toLowerCase());
      return { network: known ? network.toLowerCase() : "custom", url, label, icon };
    });
}

export function socialLinesText(rows) {
  return rows
    .filter((r) => r.url)
    .map((r) => [r.network, r.url, r.label, r.icon].join(" | ").replace(/(\s*\|\s*)+$/, ""))
    .join("\n");
}

// Any number of social icons: a network and a link each (a name and an icon image too for "Custom")
export function SocialLinksEditor({ value, onChange, label }) {
  const [rows, setRows] = useState(() => parseSocialLines(value));
  const emitted = useRef(socialLinesText(rows));

  // Take in a change made elsewhere (the code editor, undo), not our own echo
  useEffect(() => {
    if ((value || "") !== emitted.current) {
      emitted.current = value || "";
      setRows(parseSocialLines(value));
    }
  }, [value]);

  const commit = (next) => {
    setRows(next);
    emitted.current = socialLinesText(next);
    onChange(emitted.current);
  };

  const update = (index, patch) =>
    commit(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const move = (index, step) => {
    const to = index + step;
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    [next[index], next[to]] = [next[to], next[index]];
    commit(next);
  };

  return (
    <div className="grid gap-2">
      {rows.map((row, i) => (
        <div key={i} className="grid gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex items-center gap-1.5">
            <select
              className={inputClass}
              value={row.network}
              aria-label={`${label}: network ${i + 1}`}
              onChange={(e) => update(i, { network: e.target.value })}
            >
              {SOCIAL_NETWORKS.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => move(i, -1)}
              disabled={i === 0}
              className="rounded p-1 text-slate-600 hover:text-orange-600 disabled:opacity-30"
              aria-label="Move link up"
            >
              <Icon name="arrow-up" className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => move(i, 1)}
              disabled={i === rows.length - 1}
              className="rounded p-1 text-slate-600 hover:text-orange-600 disabled:opacity-30"
              aria-label="Move link down"
            >
              <Icon name="arrow-down" className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => commit(rows.filter((_, j) => j !== i))}
              className="rounded p-1 text-slate-600 hover:text-red-600"
              aria-label="Delete link"
            >
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>

          <input
            className={inputClass}
            type="url"
            value={row.url}
            placeholder="https://"
            aria-label={`${label}: link ${i + 1}`}
            onChange={(e) => update(i, { url: e.target.value })}
          />

          {row.network === "custom" && (
            <>
              <input
                className={inputClass}
                value={row.label}
                placeholder="Name (read out by screen readers)"
                aria-label={`${label}: name ${i + 1}`}
                onChange={(e) => update(i, { label: e.target.value })}
              />
              <input
                className={inputClass}
                type="url"
                value={row.icon}
                placeholder="Icon image address (optional)"
                aria-label={`${label}: icon image ${i + 1}`}
                onChange={(e) => update(i, { icon: e.target.value })}
              />
            </>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => commit([...rows, { network: "instagram", url: "", label: "", icon: "" }])}
        className="flex h-10 items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 text-sm font-medium text-violet-600 hover:bg-slate-100"
      >
        <span aria-hidden="true">+</span> Add social link
      </button>
    </div>
  );
}
