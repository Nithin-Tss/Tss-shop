import { PanelTop, PanelBottom } from "lucide-react";
import { getEditingThemeId } from "@/lib/editingTheme";

export const LAYOUT_ROWS = [
  {
    part: "top",
    group: "header",
    file: "sections/header.liquid",
    name: "Header",
    hint: "Announcement, logo and navigation",
    icon: PanelTop,
  },
  {
    part: "bottom",
    group: "footer",
    file: "sections/footer.liquid",
    name: "Footer",
    hint: "Links, social and copyright",
    icon: PanelBottom,
  },
];

// A labelled group in the sections list (Header / Template / Footer) on the navy panel, divided from the one above
export function GroupHeading({ children, count }) {
  return (
    <h3 className="mt-2 flex items-center gap-2.5 px-4 pb-1.5 pt-4 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 after:h-px after:flex-1 after:bg-slate-200">
      {children}
      {count != null && (
        <span className="-ml-1 font-semibold normal-case tracking-normal text-slate-400 tabular-nums">
          {count}
        </span>
      )}
    </h3>
  );
}

export function LayoutRows({ part, selected, themeGroup, synced = {}, onOpen }) {
  const rows = LAYOUT_ROWS.filter((row) => row.part === part);

  return (
    <ul className={`px-2 ${part === "top" ? "mb-1" : "mt-1"}`}>
      {rows.map((row) => {
        const active = synced?.[row.group]
          ? selected === row.group
          : selected === "theme" && themeGroup === row.group;

        const RowIcon = row.icon || PanelTop;
        return (
          <li
            key={row.group}
            className={`group flex items-center gap-1 rounded-lg pr-1 transition-colors ${
              active ? "bg-slate-100 ring-1 ring-inset ring-slate-200" : "hover:bg-slate-50"
            }`}
          >
            <button
              type="button"
              onClick={() => onOpen(row.group)}
              aria-current={active ? "true" : undefined}
              className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-lg py-1.5 pl-1.5 text-left text-[13px]"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  active
                    ? "bg-orange-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_6px_-2px_rgba(17,24,39,0.6)]"
                    : "bg-white text-slate-500 shadow-xs ring-1 ring-inset ring-slate-200 group-hover:text-ink group-hover:ring-slate-300"
                }`}
              >
                <RowIcon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 leading-snug">
                <span className={`block truncate font-semibold text-ink`}>{row.name}</span>
                <span className={`block truncate text-[11px] text-slate-500`}>{row.hint}</span>
              </span>
            </button>
            {row.file && (
              <a
                href={`/editor-demo?${new URLSearchParams({
                  file: row.file,
                  ...(getEditingThemeId() ? { theme: getEditingThemeId() } : {}),
                }).toString()}`}
                target="_blank"
                rel="noopener noreferrer"
                title={`Edit code: ${row.file}`}
                className={`inline-flex h-7 shrink-0 items-center rounded-md px-2 text-[11px] font-semibold transition-colors ${
                  active
                    ? "text-slate-600 hover:bg-white hover:text-ink"
                    : "text-slate-500 hover:bg-slate-100 hover:text-ink"
                }`}
              >
                Edit code
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function CenteredMessage({ children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-6 text-center text-sm text-slate-600">
      <p>{children}</p>
    </div>
  );
}
