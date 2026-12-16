import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Languages, Search } from "lucide-react";
import { LANGUAGES, getLanguage, setLanguage } from "@/lib/language";

const GOLD_ACCENT = "#B08D57";
const GOLD_TEXT = "#8F6B32";
const GOLD_SOFT_BG = "#FBF4E8";
const GOLD_BORDER = "rgba(176, 141, 87, 0.35)";

export default function LanguagesSettings() {
  const [current, setCurrent] = useState(getLanguage);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const searchInputRef = useRef(null);
  const listboxId = useId();

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      ([code, name, native]) =>
        name.toLowerCase().includes(q) ||
        native.toLowerCase().includes(q) ||
        code.toLowerCase() === q
    );
  }, [query]);

  const currentEntry = useMemo(
    () => LANGUAGES.find(([c]) => c === current) || LANGUAGES.find(([c]) => c === "en"),
    [current]
  );

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Focus search input when opening
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [open]);

  const choose = async (code) => {
    setOpen(false);
    setQuery("");
    if (code === current) return;

    setCurrent(code);
    setBusy(true);
    setError("");
    try {
      await setLanguage(code);
    } catch (e) {
      setError(e?.message || "Could not change the language.");
    } finally {
      setBusy(false);
      triggerRef.current?.focus();
    }
  };

  const handleToggle = () => {
    if (busy) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setQuery("");
        const activeIdx = LANGUAGES.findIndex(([c]) => c === current);
        setHighlightedIndex(activeIdx >= 0 ? activeIdx : 0);
      }
      return next;
    });
  };

  const handleSearchKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (visible.length === 0) return;
      setHighlightedIndex((prev) => (prev + 1) % visible.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (visible.length === 0) return;
      setHighlightedIndex((prev) => (prev - 1 + visible.length) % visible.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = visible[highlightedIndex] || visible[0];
      if (target) {
        choose(target[0]);
      }
    }
  };

  return (
    <section className="rounded-2xl border border-[#EAECEF] bg-white shadow-xs">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAECEF] px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
            style={{ backgroundColor: GOLD_SOFT_BG, borderColor: GOLD_BORDER }}
          >
            <Languages size={20} style={{ color: GOLD_TEXT }} />
          </div>
          <div>
            <h2 className="text-[18px] font-semibold tracking-tight text-gray-900">Languages</h2>
            <p className="mt-0.5 text-[13px] text-gray-500">
              Choose the language displayed across your store.
            </p>
          </div>
        </div>

        {busy && (
          <span className="rounded-full border border-[#EAECEF] bg-[#FAFAFB] px-3 py-1 text-[12px] font-medium text-gray-600">
            Translating…
          </span>
        )}
      </div>

      {/* Selector Content */}
      <div className="p-5 sm:p-6">
        <div className="max-w-lg space-y-2" ref={containerRef}>
          <label
            htmlFor="store-language-selector"
            className="block text-[13px] font-medium text-gray-800"
          >
            Store language
          </label>

          <div className="relative">
            <button
              id="store-language-selector"
              ref={triggerRef}
              type="button"
              disabled={busy}
              onClick={handleToggle}
              aria-haspopup="listbox"
              aria-expanded={open}
              aria-controls={listboxId}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-left text-[13px] transition hover:border-gray-300 focus:border-[#B08D57] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium text-gray-900">
                  {currentEntry ? currentEntry[1] : current}
                </span>
                {currentEntry && currentEntry[2] !== currentEntry[1] && (
                  <span className="truncate text-gray-500">({currentEntry[2]})</span>
                )}
              </span>
              <ChevronDown
                size={16}
                className={`shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
              />
            </button>

            {open && (
              <div className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-xl border border-[#EAECEF] bg-white shadow-lg">
                {/* Search input */}
                <div className="border-b border-[#EAECEF] bg-[#FAFAFB] p-2.5">
                  <div className="relative">
                    <Search
                      size={14}
                      className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setHighlightedIndex(0);
                      }}
                      onKeyDown={handleSearchKeyDown}
                      placeholder="Search languages..."
                      aria-label="Search languages"
                      className="w-full rounded-lg border border-gray-200 bg-white py-2 pr-3 pl-8 text-[13px] text-gray-900 outline-none focus:border-[#B08D57]"
                    />
                  </div>
                </div>

                {/* Vertical options list */}
                <ul
                  id={listboxId}
                  role="listbox"
                  aria-label="Available languages"
                  className="max-h-72 overflow-y-auto py-1"
                >
                  {visible.map(([code, name, native], index) => {
                    const active = code === current;
                    const highlighted = index === highlightedIndex;
                    return (
                      <li key={code} role="option" aria-selected={active} className="px-1.5">
                        <button
                          type="button"
                          onClick={() => choose(code)}
                          onMouseEnter={() => setHighlightedIndex(index)}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-[13px] transition ${
                            active
                              ? "font-medium text-gray-900"
                              : highlighted
                                ? "bg-gray-50 text-gray-900"
                                : "text-gray-700 hover:bg-gray-50"
                          }`}
                          style={active ? { backgroundColor: GOLD_SOFT_BG } : undefined}
                        >
                          <span className="flex min-w-0 items-baseline gap-2">
                            <span className="truncate font-medium">{name}</span>
                            <span className="truncate text-[12px] text-gray-500">{native}</span>
                          </span>
                          {active && (
                            <Check size={15} className="shrink-0" style={{ color: GOLD_ACCENT }} />
                          )}
                        </button>
                      </li>
                    );
                  })}

                  {visible.length === 0 && (
                    <li className="px-4 py-6 text-center text-[13px] text-gray-500">
                      No languages found
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>

          {error && <p className="pt-1 text-[12px] text-red-600">{error}</p>}
        </div>
      </div>
    </section>
  );
}
