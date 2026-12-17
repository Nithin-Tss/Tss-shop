import { useEffect, useMemo, useRef, useState } from "react";
import {
  Settings,
  Search,
  Check,
  ChevronDown,
  Layers,
  Receipt,
  Users,
  ShieldCheck,
  CreditCard,
  ShoppingCart,
  User,
  Truck,
  Percent,
  MapPin,
  Globe,
  KeyRound,
  LayoutGrid,
  Store,
  Link2,
  Webhook,
  ScrollText,
  Activity,
  Bell,
  Braces,
  Languages,
  Lock,
  FileText,
  Building2,
} from "lucide-react";
import {
  ALL_COUNTRIES,
  DEFAULT_COUNTRY,
  findCountry,
  formatPhoneE164,
  parseStoredPhone,
  validatePhone,
} from "@/lib/countries";
import { currencyOptions } from "@/lib/formatPrice";
import { emailError, isValidEmail } from "@/lib/validation";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiDelete, apiGet, apiPatch, apiPost, syncAccess } from "@/lib/api";
import { STORES_PATH, getActiveStore, getSession, storeCan } from "@/lib/auth";
import AdminSidebar, { AdminHeader } from "@/components/AdminSidebar";
import AuditLog from "@/pages/AdminAuditLog";
import PaymentsSettings from "@/components/PaymentsSettings";
import TaxSettings from "@/components/TaxSettings";
import ShippingSettings from "@/components/ShippingSettings";
import { RolesSettings, UsersSettings } from "@/components/TeamSettings";
import ApiKeysSettings from "@/components/ApiKeysSettings";
import NotificationsSettings from "@/components/NotificationsSettings";
import { useFlags } from "@/lib/featureFlags";
import DomainsSettings from "@/components/DomainsSettings";
import LanguagesSettings from "@/components/LanguagesSettings";
import MetafieldsSettings from "@/components/MetafieldsSettings";
import PoliciesSettings from "@/components/PoliciesSettings";
import CustomerPrivacySettings from "@/components/CustomerPrivacySettings";
import CheckoutSettings from "@/components/CheckoutSettings";
import CustomerAccountsSettings from "@/components/CustomerAccountsSettings";
import CurrencySettings from "@/components/CurrencySettings";
import PlanSettings from "@/components/PlanSettings";
import BillingSettings from "@/components/BillingSettings";
import MarketsSettings from "@/components/MarketsSettings";
import AppsSettings from "@/components/AppsSettings";
import CustomerEventsSettings from "@/components/CustomerEventsSettings";
import SalesChannelsSettings from "@/components/SalesChannelsSettings";
import Icon from "@/components/Icons";

// [IANA name, label]; the backend validates the name
/**
 * Themed replacement for a native <select>.
 *
 * A simple dropdown: the list opens directly below its trigger and closes when an option is picked
 * or when clicking outside. The selected row uses the admin gold (#B08D57).
 *
 * options: [{ value, label, leading?, hint?, badge?, searchText? }]
 *   leading    - node shown before the label (e.g. a flag)
 *   hint       - small muted text after the label
 *   badge      - small chip on the right (e.g. a calling code)
 *   searchText - extra text matched by the search box
 *
 * filterFn(query, options) - optional custom search; returns the matching options in display order.
 *
 * renderTrigger(selectedOption) - optional custom content for the closed box.
 */
function ThemedSelect({
  value,
  onChange,
  options,
  searchable = false,
  searchPlaceholder = "Search...",
  filterFn,
  placeholder = "Select",
  ariaLabel,
  id,
  disabled = false,
  renderTrigger,
  menuWidth,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);

  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return options;
    if (filterFn) return filterFn(q, options);
    return options.filter((o) =>
      `${o.label} ${o.hint ?? ""} ${o.badge ?? ""} ${o.searchText ?? ""} ${o.value}`
        .toLowerCase()
        .includes(q)
    );
  }, [options, query, searchable, filterFn]);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  const choose = (opt) => {
    onChange(opt.value);
    close();
    triggerRef.current?.focus();
  };

  // Click outside closes.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current?.contains(e.target)) return;
      setOpen(false);
      setQuery("");
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // On open: focus search, start keyboard highlight on the selected row and scroll it into view.
  useEffect(() => {
    if (!open) return;
    setActive(options.findIndex((o) => o.value === value));
    if (searchable) searchRef.current?.focus();
    requestAnimationFrame(() => {
      listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Reset highlight to the first match while searching.
  useEffect(() => {
    if (open && query) setActive(filtered.length ? 0 : -1);
  }, [query, filtered.length, open]);

  const move = (delta) => {
    if (!filtered.length) return;
    const next = (active + delta + filtered.length) % filtered.length;
    setActive(next);
    listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else move(-1);
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      const opt = filtered[active >= 0 ? active : 0];
      if (opt) choose(opt);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      close();
      triggerRef.current?.focus();
    }
  };

  const triggerClass =
    className ||
    "flex h-10 w-full items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-left text-sm text-ink outline-none transition hover:border-[#B08D57]/60 focus:border-[#B08D57] focus:ring-1 focus:ring-[#B08D57]/30 focus-visible:outline-none! disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

  return (
    <div ref={wrapRef} className="relative w-full">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        onKeyDown={onKeyDown}
        className={triggerClass}
      >
        {renderTrigger ? (
          renderTrigger(selected)
        ) : (
          <span className={`min-w-0 flex-1 truncate ${selected ? "" : "text-slate-400"}`}>
            {selected ? selected.label : placeholder}
          </span>
        )}
        <ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={2} />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          style={{ minWidth: menuWidth }}
          className="absolute left-0 top-full z-50 mt-1.5 w-full max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white font-sans text-sm shadow-xl"
        >
          {searchable && (
            <div className="border-b border-slate-100 bg-slate-50 p-2">
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400"
                  strokeWidth={2}
                />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-sm text-ink placeholder:text-slate-400 outline-none focus:border-[#B08D57] focus:ring-1 focus:ring-[#B08D57]/30 focus-visible:outline-none!"
                />
              </div>
            </div>
          )}

          <div ref={listRef} className="max-h-64 overflow-y-auto overscroll-contain py-1">
            {filtered.length === 0 ? (
              <div className="py-4 text-center text-slate-400">No results found</div>
            ) : (
              filtered.map((o, i) => {
                const isSelected = o.value === value;
                const isActive = i === active;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => choose(o)}
                    onMouseEnter={() => setActive(i)}
                    className={`flex h-10 w-full shrink-0 cursor-pointer items-center justify-between gap-2 px-3 text-left text-sm font-medium leading-5 tracking-[0.005em] transition-colors ${
                      isSelected
                        ? "bg-[#B08D57] font-semibold text-white"
                        : isActive
                          ? "bg-[#B08D57]/15 text-[#8F6B32]"
                          : "text-ink"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {o.leading != null && (
                        <span className="shrink-0 text-base leading-none">{o.leading}</span>
                      )}
                      <span className="truncate">{o.label}</span>
                      {o.hint && (
                        <span
                          className={`shrink-0 text-[11px] font-normal uppercase ${
                            isSelected ? "text-white/80" : "text-slate-400"
                          }`}
                        >
                          ({o.hint})
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {o.badge && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-xs font-medium ${
                            isSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {o.badge}
                        </span>
                      )}
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-white" strokeWidth={2.25} />
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const TIME_ZONES = [
  ["Asia/Kolkata", "(GMT+05:30) Chennai, Kolkata, Mumbai, New Delhi"],
  ["Australia/Melbourne", "(GMT+10:00) Canberra, Melbourne"],
  ["Europe/London", "(GMT+00:00) London"],
  ["America/New_York", "(GMT-05:00) Eastern Time"],
];

const CURRENCIES = [
  ["INR", "Indian Rupee (INR ₹)"],
  ["AUD", "Australian Dollar (AUD $)"],
  ["USD", "US Dollar (USD $)"],
  ["GBP", "British Pound (GBP £)"],
  ["EUR", "Euro (EUR €)"],
];

const REGIONS = ["Australia", "India", "United States", "United Kingdom"];

const settingsMenu = [
  { label: "General" },
  { label: "Business details", nested: true },
  { label: "Plan" },
  { label: "Billing" },
  { label: "Users", permission: "members.view" },
  { label: "Roles", nested: true, permission: "members.view" },
  { label: "Audit log", permission: "audit.view" },
  { label: "Payments" },
  { label: "Checkout" },
  { label: "Customer accounts", permission: "settings.manage" },
  { label: "Shipping and delivery" },
  { label: "Taxes and duties" },
  { label: "Locations" },
  { label: "Markets" },
  { label: "Apps" },
  { label: "API keys", permission: "api_keys.view", flag: "api_keys" },
  {
    label: "Webhooks",
    permission: "webhooks.manage",
    href: "/admin/online-store/webhooks",
  },
  { label: "Sales channels" },
  { label: "Domains" },
  { label: "Customer events" },
  { label: "Notifications" },
  { label: "Metafields and metaobjects", permission: "products.view" },
  { label: "Languages" },
  { label: "Customer privacy", permission: "settings.manage" },
  { label: "Policies" },
];

// Settings icons (sidebar, page header, placeholder) using standard Lucide icons
const SETTINGS_ICON_COMPONENTS = {
  General: Settings,
  "Business details": Building2,
  Plan: Layers,
  Billing: Receipt,
  Users: Users,
  Roles: ShieldCheck,
  "Audit log": ScrollText,
  Payments: CreditCard,
  Checkout: ShoppingCart,
  "Customer accounts": User,
  "Shipping and delivery": Truck,
  "Taxes and duties": Percent,
  Locations: MapPin,
  Markets: Globe,
  "API keys": KeyRound,
  Apps: LayoutGrid,
  "Sales channels": Store,
  Domains: Link2,
  Webhooks: Webhook,
  "Customer events": Activity,
  Notifications: Bell,
  "Metafields and metaobjects": Braces,
  Languages: Languages,
  "Customer privacy": Lock,
  Policies: FileText,
};

function SettingsIcon({ label, size = 18 }) {
  const Comp = SETTINGS_ICON_COMPONENTS[label] || Settings;
  return <Comp size={size} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />;
}

// Settings > Locations: list, add and rename the store's inventory locations (used by Transfers etc.)
function LocationsSettings() {
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [saving, setSaving] = useState(false);

  const applyLocations = (res) => {
    if (res.ok) {
      setLocations(Array.isArray(res.data) ? res.data : res.data?.results || []);
      setError("");
    } else {
      setError(res.error);
    }
    setLoading(false);
  };

  const load = () => apiGet("/api/v1/inventory/locations/").then(applyLocations);

  useEffect(() => {
    apiGet("/api/v1/inventory/locations/").then(applyLocations);
  }, []);

  const addLocation = async (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setSaving(true);
    const res = await apiPost("/api/v1/inventory/locations/", { name });
    if (res.ok) {
      setNewName("");
      await load();
    } else {
      setError(res.fieldErrors?.name || res.formError || "Couldn't add the location.");
    }
    setSaving(false);
  };

  const renameLocation = async (id) => {
    const name = editName.trim();
    if (!name) return;
    setSaving(true);
    const res = await apiPatch(`/api/v1/inventory/locations/${id}/`, { name });
    if (res.ok) {
      setEditingId(null);
      await load();
    } else {
      setError(res.fieldErrors?.name || res.formError || "Couldn't rename the location.");
    }
    setSaving(false);
  };

  const inputClass =
    "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-orange-600";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-5">
        <h2 className="text-base font-semibold text-ink">Locations</h2>
        <p className="mt-1 text-sm text-slate-500">
          Places where you stock inventory. Transfers need at least two locations.
        </p>
      </div>

      {error && <p className="mx-5 mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <ul className="divide-y divide-slate-100">
        {loading ? (
          <li className="p-5 text-sm text-slate-500">Loading locations...</li>
        ) : locations.length === 0 ? (
          <li className="p-5 text-sm text-slate-500">No locations yet.</li>
        ) : (
          locations.map((loc) => (
            <li key={loc.id} className="flex items-center gap-3 px-5 py-3">
              <MapPin size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
              {editingId === loc.id ? (
                <>
                  <input
                    aria-label="Location name"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    disabled={saving || !editName.trim()}
                    onClick={() => renameLocation(loc.id)}
                    className="rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold text-white hover:bg-orange-600/90 disabled:opacity-50"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm text-ink">{loc.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(loc.id);
                      setEditName(loc.name);
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Rename
                  </button>
                </>
              )}
            </li>
          ))
        )}
      </ul>

      <form onSubmit={addLocation} className="flex gap-3 border-t border-slate-200 p-5">
        <input
          aria-label="New location name"
          placeholder="Location name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className={inputClass}
        />
        <button
          type="submit"
          disabled={saving || !newName.trim()}
          className="shrink-0 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600/90 disabled:opacity-50"
        >
          Add location
        </button>
      </form>
    </section>
  );
}

export default function AdminSettings() {
  /* =========================================================
     SELECTED SETTINGS SECTION
     ========================================================= */

  // Kept in the URL (?section=...) so a page reload — e.g. the fallback reload when switching the
  // language back to English can't be undone in place — returns to the same section.
  const [searchParams, setSearchParams] = useSearchParams();
  const sectionParam = searchParams.get("section");
  const selectedSection = settingsMenu.some((item) => item.label === sectionParam)
    ? sectionParam
    : "General";
  const setSelectedSection = (label) => {
    if (label === selectedSection) return;
    setSearchParams(label === "General" ? {} : { section: label });
  };

  const [settingsSearch, setSettingsSearch] = useState("");

  // The mobile (below lg) settings-section drawer: same menu as the desktop sidebar, opened from
  // a single trigger button instead of taking up its own box on the page.
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && setMobileMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileMenuOpen]);

  /* =========================================================
     GENERAL SETTINGS STATE
     ========================================================= */

  const [storeName, setStoreName] = useState("");

  const [email, setEmail] = useState("");

  const [phone, setPhone] = useState("");
  const [phoneCountry, setPhoneCountry] = useState(DEFAULT_COUNTRY);
  const [phoneError, setPhoneError] = useState("");

  const [address, setAddress] = useState("");

  const [currency, setCurrency] = useState("INR");

  // Every ISO 4217 currency (code, name, symbol); the short list is the fallback
  const currencyList = useMemo(() => currencyOptions(), []);

  const [backupRegion, setBackupRegion] = useState("");

  const [unitSystem, setUnitSystem] = useState("metric");

  const [weightUnit, setWeightUnit] = useState("kg");

  const [timeZone, setTimeZone] = useState("Asia/Kolkata");

  const [orderPrefix, setOrderPrefix] = useState("#");

  const [orderSuffix, setOrderSuffix] = useState("");

  const [fulfillment, setFulfillment] = useState("gift_cards");

  const [autoArchive, setAutoArchive] = useState(true);

  /* Loading and saving against the backend */

  const activeStore = getActiveStore(getSession());
  const flagsOn = useFlags();
  const storeId = activeStore?.storeId;
  // Only the store owner may change store details (the backend enforces this too)
  const isOwner = activeStore?.role === "owner";
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [loading, setLoading] = useState(Boolean(storeId));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type: "ok" | "error", text }
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!storeId) return;

    let cancelled = false;
    apiGet(`/api/v1/stores/${storeId}/`).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        const s = res.data;
        const countryHint = s.country || s.billingCountry || s.backupRegion || "";
        const parsedPhone = parseStoredPhone(s.phone ?? "", countryHint || DEFAULT_COUNTRY.name);
        setStoreName(s.storeName ?? "");
        setEmail(s.contactEmail ?? "");
        setPhone(parsedPhone.nationalNumber);
        setPhoneCountry(parsedPhone.country || findCountry(countryHint));
        setPhoneError("");
        setAddress(s.address ?? "");
        setCurrency(s.currency ?? "INR");
        setBackupRegion(s.backupRegion ?? "");
        setUnitSystem(s.unitSystem ?? "metric");
        setWeightUnit(s.weightUnit ?? "kg");
        setTimeZone(s.timezone ?? "Asia/Kolkata");
        setOrderPrefix(s.orderPrefix ?? "#");
        setOrderSuffix(s.orderSuffix ?? "");
        setFulfillment(s.autoFulfill ?? "gift_cards");
        setAutoArchive(s.autoArchive ?? true);
      } else {
        setMessage({ type: "error", text: res.error });
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [storeId]);

  // Search keeps the original country matching (names, ISO code, +dial code, usa/uk/uae aliases).
  const filterPhoneCountryOptions = useMemo(
    () => (rawQuery, opts) => {
      const q = rawQuery.trim().toLowerCase();
      const cleanQ = q.startsWith("+") ? q : `+${q}`;
      return opts
        .filter(
          ({ country: c }) =>
            c.name.toLowerCase().includes(q) ||
            c.code.toLowerCase() === q ||
            c.callingCode === cleanQ ||
            c.callingCode.includes(q) ||
            (q === "usa" && c.code === "US") ||
            (q === "uk" && c.code === "GB") ||
            (q === "uae" && c.code === "AE")
        )
        .sort(({ country: a }, { country: b }) => {
          const isAlias = (c) =>
            (q === "usa" && c.code === "US") ||
            (q === "uk" && c.code === "GB") ||
            (q === "uae" && c.code === "AE");
          if (isAlias(a) && !isAlias(b)) return -1;
          if (!isAlias(a) && isAlias(b)) return 1;
          if (a.code.toLowerCase() === q && b.code.toLowerCase() !== q) return -1;
          if (b.code.toLowerCase() === q && a.code.toLowerCase() !== q) return 1;
          if (a.callingCode === cleanQ && b.callingCode !== cleanQ) return -1;
          if (b.callingCode === cleanQ && a.callingCode !== cleanQ) return 1;
          return a.name.localeCompare(b.name);
        });
    },
    []
  );

  const phoneCountryOptions = useMemo(
    () =>
      ALL_COUNTRIES.map((c) => ({
        value: c.code,
        label: c.name,
        leading: c.flag,
        hint: c.code,
        badge: c.callingCode,
        country: c,
      })),
    []
  );

  const handleSelectPhoneCountry = (country) => {
    setPhoneCountry(country);
    if (phone.trim()) {
      const check = validatePhone(phone, country.code);
      setPhoneError(check.isValid ? "" : check.error);
    } else {
      setPhoneError("");
    }
  };

  const handleEmailChange = (e) => {
    const nextEmail = e.target.value;
    setEmail(nextEmail);
    if (errors.contactEmail) {
      const trimmed = nextEmail.trim();
      if ((!trimmed && email.trim() !== "") || isValidEmail(trimmed)) {
        setErrors((prev) => {
          const next = { ...prev };
          delete next.contactEmail;
          return next;
        });
      }
    }
  };

  const handleAddressChange = (e) => {
    const nextAddress = e.target.value;
    setAddress(nextAddress);
    if (errors.address && nextAddress.trim().length <= 500) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.address;
        return next;
      });
    }
  };

  const handlePhoneChange = (e) => {
    const raw = e.target.value;
    const hasLeadingPlus = raw.startsWith("+");
    const cleanedBody = raw.replace(/[^0-9\s\-()]/g, "");
    const sanitized = (hasLeadingPlus ? "+" : "") + cleanedBody;
    const hadDisallowed = sanitized !== raw;

    setPhone(sanitized);

    if (hadDisallowed) {
      setPhoneError(
        `Only digits (0-9), +, spaces, hyphens, and parentheses are allowed for ${phoneCountry.name} (${phoneCountry.callingCode}).`
      );
    } else if (phoneError || errors.phone) {
      const check = validatePhone(sanitized, phoneCountry.code);
      setPhoneError(check.isValid || !sanitized.trim() ? "" : check.error);
    }

    if (errors.phone) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.phone;
        return next;
      });
    }
  };

  /* =========================================================
     SEARCH SETTINGS
     ========================================================= */

  const filteredSettings = settingsMenu.filter(
    (item) =>
      (!item.permission || storeCan(activeStore, item.permission)) &&
      (!item.flag || flagsOn(item.flag)) &&
      item.label.toLowerCase().includes(settingsSearch.toLowerCase())
  );

  /* =========================================================
     MENU CLICK
     ========================================================= */

  const handleMenuClick = (label) => {
    const target = settingsMenu.find((item) => item.label === label);
    if (target?.href) {
      navigate(target.href);
      return;
    }
    if (target?.permission && !storeCan(activeStore, target.permission)) return;
    setSelectedSection(label);
  };

  // A section the person may not open (e.g. reached through a "Manage" link or a stale selection)
  const sectionAllowed = (() => {
    const item = settingsMenu.find((i) => i.label === selectedSection);
    return !item?.permission || storeCan(activeStore, item.permission);
  })();

  /* =========================================================
     SAVE
     ========================================================= */

  const handleSave = async () => {
    if (!storeId || saving || !isOwner) return;

    const contactEmailErr = email.trim() ? emailError(email) : "";
    const phoneCheck = validatePhone(phone, phoneCountry.code);
    const addressErr =
      address.trim().length > 500 ? "Ensure this field has no more than 500 characters." : "";
    const validationErrors = {};

    if (contactEmailErr) {
      validationErrors.contactEmail = contactEmailErr;
    }
    if (!phoneCheck.isValid) {
      validationErrors.phone = phoneCheck.error;
      setPhoneError(phoneCheck.error);
    } else {
      setPhoneError("");
    }
    if (addressErr) {
      validationErrors.address = addressErr;
    }

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setMessage({ type: "error", text: "Please fix the highlighted fields." });
      return;
    }

    setSaving(true);
    setMessage(null);
    setErrors({});
    setPhoneError("");

    const normalizedPhone = phone.trim() ? formatPhoneE164(phone, phoneCountry.code) : "";

    const res = await apiPatch(`/api/v1/stores/${storeId}/`, {
      storeName,
      contactEmail: email,
      phone: normalizedPhone,
      address,
      currency,
      backupRegion,
      unitSystem,
      weightUnit,
      timezone: timeZone,
      orderPrefix,
      orderSuffix,
      autoFulfill: fulfillment,
      autoArchive,
    });

    setSaving(false);

    if (res.ok) {
      if (normalizedPhone) {
        const parsedSaved = parseStoredPhone(normalizedPhone, phoneCountry.name);
        setPhone(parsedSaved.nationalNumber);
      } else {
        setPhone("");
      }
      syncAccess({ force: true }); // the sidebar shows the store name
      setMessage({ type: "ok", text: "General settings saved." });
      return;
    }

    if (res.fieldErrors?.phone) {
      setPhoneError(res.fieldErrors.phone);
    }
    setErrors(res.fieldErrors);
    setMessage({
      type: "error",
      text:
        res.status === 403
          ? "Only the store owner can change store settings."
          : res.formError || "Please fix the highlighted fields.",
    });
  };

  const handleDeleteStore = async () => {
    if (!storeId || deleting || !isOwner) return;

    const name = storeName || activeStore?.storeName || "this store";
    if (
      !window.confirm(`Delete "${name}"? The store will be closed and removed from your account.`)
    )
      return;
    const typed = window.prompt(`Type the store name to confirm:\n${name}`);
    if (typed === null) return;
    if (typed.trim() !== name) {
      setMessage({ type: "error", text: "The name didn't match, so the store was not deleted." });
      return;
    }

    setDeleting(true);
    setMessage(null);
    const res = await apiDelete(`/api/v1/stores/${storeId}/`);

    if (res.ok) {
      await syncAccess({ force: true }); // the closed store drops out of the session
      navigate(STORES_PATH);
      return;
    }

    setDeleting(false);
    setMessage({
      type: "error",
      text: res.error || "Could not delete the store.",
    });
  };

  const FIELD_NAMES = {
    storeName: "Store name",
    contactEmail: "Store email",
    phone: "Phone number",
    address: "Store address",
    currency: "Currency",
    backupRegion: "Backup region",
    unitSystem: "Unit system",
    weightUnit: "Weight unit",
    timezone: "Time zone",
    orderPrefix: "Order prefix",
    orderSuffix: "Order suffix",
    autoFulfill: "Order processing",
  };

  const saveBanner = message && (
    <div
      className={`mb-5 rounded-xl border px-4 py-3 text-sm ${
        message.type === "ok"
          ? "border-green-200 bg-green-50 text-green-800"
          : "border-red-200 bg-red-50 text-red-700"
      }`}
    >
      <p>{message.text}</p>
      {Object.entries(errors).map(([name, text]) => (
        <p key={name} className="mt-1">
          {FIELD_NAMES[name] || name}: {text}
        </p>
      ))}
    </div>
  );

  const saveLabel = saving ? "Saving…" : "Save";

  /* =========================================================
     GENERAL PAGE
     ========================================================= */

  const UI = {
    card: "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm",
    // Same as card but without clipping, so dropdown lists can extend past the card edge.
    cardOpen: "rounded-2xl border border-slate-200 bg-white shadow-sm",
    head: "border-b border-slate-200 px-5 py-4 sm:px-6",
    body: "p-5 sm:px-6",
    title: "text-base font-semibold leading-6 text-ink",
    help: "mt-0.5 text-sm leading-5 text-slate-600",
    label: "text-sm font-semibold leading-5 text-ink",
    row: "flex flex-col gap-3 py-4 first:pt-0 last:pb-0 lg:flex-row lg:items-center lg:justify-between lg:gap-8",
    input:
      "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-ink outline-none transition focus:border-[#B08D57] focus:ring-1 focus:ring-[#B08D57]/30 disabled:bg-slate-50 disabled:text-slate-400",
    inputClass: (hasError) =>
      `h-10 w-full rounded-lg border px-3 text-sm text-ink outline-none transition disabled:bg-slate-50 disabled:text-slate-400 ${
        hasError
          ? "border-red-400 bg-red-50/30 focus:border-red-500 focus:ring-1 focus:ring-red-300"
          : "border-slate-300 bg-white focus:border-[#B08D57] focus:ring-1 focus:ring-[#B08D57]/30"
      }`,
    field: "w-full lg:w-[320px] lg:shrink-0",
    iconBox:
      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600",
    link: "flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition hover:bg-slate-50",
    pill: "shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-ink",
  };

  const iconTile = (name) => (
    <span className={UI.iconBox}>
      <Icon name={name} className="h-[18px] w-[18px]" strokeWidth={1.75} />
    </span>
  );

  // Left: label + helper. Right: control (same width everywhere).
  const fieldRow = ({ icon, title, help, htmlFor, children }) => (
    <div className={UI.row}>
      <div className="flex min-w-0 items-center gap-3.5">
        {icon && iconTile(icon)}
        <div className="min-w-0">
          {htmlFor ? (
            <label htmlFor={htmlFor} className={UI.label}>
              {title}
            </label>
          ) : (
            <p className={UI.label}>{title}</p>
          )}
          {help && <p className={UI.help}>{help}</p>}
        </div>
      </div>
      <div className={UI.field}>{children}</div>
    </div>
  );

  const linkRow = ({ icon, title, help, action, onClick }) => (
    <button type="button" onClick={onClick} className={UI.link}>
      <span className="flex min-w-0 items-center gap-3.5">
        {iconTile(icon)}
        <span className="min-w-0">
          <span className={`block ${UI.label}`}>{title}</span>
          {help && <span className={`block ${UI.help}`}>{help}</span>}
        </span>
      </span>
      {action ? (
        <span className={UI.pill}>{action}</span>
      ) : (
        <Icon name="chevron-right" className="h-4 w-4 text-slate-400" />
      )}
    </button>
  );

  const sectionHead = (title, help) => (
    <div className={UI.head}>
      <h2 className={UI.title}>{title}</h2>
      {help && <p className={UI.help}>{help}</p>}
    </div>
  );

  const renderGeneral = () => {
    return (
      <fieldset disabled={!isOwner} className="min-w-0 space-y-6 border-0 p-0">
        {!isOwner && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Only the store owner can view and edit store settings.
          </div>
        )}
        {saveBanner}

        {/* =====================================================
            BUSINESS DETAILS
            ===================================================== */}

        <section className={UI.card}>
          <div className={UI.head}>
            <h2 className={UI.title}>Business details</h2>

            <p className={UI.help}>
              Business entity used for financial products, markets, apps, and taxes in this store.
            </p>
          </div>

          <div className={UI.body}>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              {linkRow({
                icon: "building-2",
                title: storeName || "Your store",
                help: "Private corporation · Business details",
                onClick: () => handleMenuClick("Business details"),
              })}
            </div>
          </div>
        </section>

        {/* =====================================================
            STORE CONTACT DETAILS
            ===================================================== */}

        <section className={UI.cardOpen}>
          <div className={UI.head}>
            <h2 className={UI.title}>Store contact details</h2>

            <p className={UI.help}>Contact information associated with your store.</p>
          </div>

          <div className="divide-y divide-slate-200 p-5 sm:px-6">
            {/* STORE NAME */}

            {fieldRow({
              icon: "store",
              title: "Store name",
              help: "The name displayed for your store.",
              children: (
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className={UI.input}
                />
              ),
            })}

            {/* STORE EMAIL */}

            {fieldRow({
              icon: "mail",
              title: "Store email",
              help: "Email used to contact your store.",
              htmlFor: "store-contact-email",
              children: (
                <>
                  <input
                    id="store-contact-email"
                    type="email"
                    value={email}
                    onChange={handleEmailChange}
                    aria-invalid={Boolean(errors.contactEmail)}
                    placeholder="Enter email"
                    className={UI.inputClass(Boolean(errors.contactEmail))}
                  />
                  {errors.contactEmail && (
                    <p className="mt-1.5 text-xs text-red-600">{errors.contactEmail}</p>
                  )}
                </>
              ),
            })}

            {/* PHONE */}

            <div className={UI.row}>
              <div className="flex min-w-0 items-center gap-3.5">
                {iconTile("phone")}

                <div className="min-w-0">
                  <label htmlFor="store-contact-phone" className={UI.label}>
                    Phone number
                  </label>

                  <p className={UI.help}>Store contact phone number.</p>
                </div>
              </div>

              <div className={`min-w-0 ${UI.field}`}>
                <div className="flex items-stretch gap-2">
                  <div className="shrink-0">
                    <ThemedSelect
                      ariaLabel="Phone country code"
                      value={phoneCountry.code}
                      onChange={(code) => {
                        const c = ALL_COUNTRIES.find((x) => x.code === code);
                        if (c) handleSelectPhoneCountry(c);
                      }}
                      options={phoneCountryOptions}
                      searchable
                      searchPlaceholder="Search country or code..."
                      filterFn={filterPhoneCountryOptions}
                      menuWidth={288}
                      className="flex h-10 min-w-[6.5rem] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-ink outline-none transition hover:border-[#B08D57]/60 focus:border-[#B08D57] focus:ring-1 focus:ring-[#B08D57]/30 focus-visible:outline-none!"
                      renderTrigger={() => (
                        <>
                          <span className="text-base leading-none">{phoneCountry.flag}</span>
                          <span className="font-mono text-xs font-medium text-slate-700">
                            {phoneCountry.callingCode}
                          </span>
                        </>
                      )}
                    />
                  </div>

                  <input
                    id="store-contact-phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={handlePhoneChange}
                    onBlur={() => {
                      if (phone.trim()) {
                        const check = validatePhone(phone, phoneCountry.code);
                        setPhoneError(check.isValid ? "" : check.error);
                      } else {
                        setPhoneError("");
                      }
                    }}
                    aria-invalid={Boolean(phoneError || errors.phone)}
                    placeholder="Enter phone number"
                    className={`h-10 min-w-0 flex-1 rounded-lg border px-3 text-sm outline-none transition disabled:bg-slate-50 disabled:text-slate-400 ${
                      phoneError || errors.phone
                        ? "border-red-400 bg-red-50/30 text-slate-900 focus:border-red-500 focus:ring-1 focus:ring-red-300"
                        : "border-slate-300 bg-white text-slate-900 focus:border-[#B08D57] focus:ring-1 focus:ring-[#B08D57]/30"
                    }`}
                  />
                </div>

                {(phoneError || errors.phone) && (
                  <p className="mt-1.5 text-xs text-red-600">{phoneError || errors.phone}</p>
                )}
              </div>
            </div>

            {/* ADDRESS */}

            {fieldRow({
              icon: "map-pin",
              title: "Store address",
              help: "Address associated with your store.",
              htmlFor: "store-contact-address",
              children: (
                <>
                  <input
                    id="store-contact-address"
                    type="text"
                    value={address}
                    onChange={handleAddressChange}
                    aria-invalid={Boolean(errors.address)}
                    placeholder="Enter store address"
                    className={UI.inputClass(Boolean(errors.address))}
                  />
                  {errors.address && (
                    <p className="mt-1.5 text-xs text-red-600">{errors.address}</p>
                  )}
                </>
              ),
            })}
          </div>
        </section>

        {/* =====================================================
            STORE DEFAULTS
            ===================================================== */}

        <section className={UI.cardOpen}>
          <div className={UI.head}>
            <h2 className={UI.title}>Store defaults</h2>

            <p className={UI.help}>Default settings used by your store.</p>
          </div>

          <div className="divide-y divide-slate-200 p-5 sm:px-6">
            {/* CURRENCY */}

            <div className="py-4 first:pt-0">
              {fieldRow({
                icon: "banknote",
                title: "Currency display",
                help: "Choose the currencies shoppers can switch to below.",
                children: (
                  <ThemedSelect
                    ariaLabel="Currency"
                    value={currency}
                    onChange={setCurrency}
                    searchable
                    searchPlaceholder="Search currency..."
                    options={(currencyList.length
                      ? currencyList.map((c) => [c.code, `${c.name} (${c.code} ${c.symbol})`])
                      : CURRENCIES
                    ).map(([code, label]) => ({ value: code, label }))}
                  />
                ),
              })}

              <div className="mt-4">
                <CurrencySettings
                  storeId={storeId}
                  baseCurrency={currency}
                  currencies={currencyList}
                />
              </div>
            </div>

            {/* BACKUP REGION */}

            {fieldRow({
              icon: "globe",
              title: "Backup region",
              help: "Determines settings for customers outside your markets.",
              children: (
                <ThemedSelect
                  ariaLabel="Backup region"
                  value={backupRegion}
                  onChange={setBackupRegion}
                  options={[
                    { value: "", label: "Not set" },
                    ...REGIONS.map((region) => ({ value: region, label: region })),
                  ]}
                />
              ),
            })}

            {/* UNIT SYSTEM */}

            {fieldRow({
              icon: "ruler",
              title: "Unit system",
              help: "Used to display measurements across your store.",
              children: (
                <ThemedSelect
                  ariaLabel="Unit system"
                  value={unitSystem}
                  onChange={setUnitSystem}
                  options={[
                    { value: "metric", label: "Metric system" },
                    { value: "imperial", label: "Imperial system" },
                  ]}
                />
              ),
            })}

            {/* WEIGHT UNIT */}

            {fieldRow({
              icon: "scale",
              title: "Default weight unit",
              help: "Used to calculate shipping rates and product weights.",
              children: (
                <ThemedSelect
                  ariaLabel="Default weight unit"
                  value={weightUnit}
                  onChange={setWeightUnit}
                  options={[
                    { value: "kg", label: "Kilogram (kg)" },
                    { value: "g", label: "Gram (g)" },
                    { value: "lb", label: "Pound (lb)" },
                    { value: "oz", label: "Ounce (oz)" },
                  ]}
                />
              ),
            })}

            {/* TIME ZONE */}

            {fieldRow({
              icon: "clock",
              title: "Time zone",
              help: "Sets the time for when orders and analytics are recorded.",
              children: (
                <ThemedSelect
                  ariaLabel="Time zone"
                  value={timeZone}
                  onChange={setTimeZone}
                  searchable
                  searchPlaceholder="Search time zone..."
                  options={TIME_ZONES.map(([zone, label]) => ({ value: zone, label }))}
                />
              ),
            })}
          </div>
        </section>

        {/* =====================================================
            ORDER ID FORMAT
            ===================================================== */}

        <section className={UI.card}>
          <div className={UI.body}>
            <h2 className={UI.title}>Order ID format</h2>

            <p className={UI.help}>
              Shown on the order page, customer pages, and customer order notifications to identify
              orders.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              {/* PREFIX */}

              <div>
                <label className={UI.label}>Prefix</label>

                <input
                  type="text"
                  value={orderPrefix}
                  onChange={(e) => setOrderPrefix(e.target.value)}
                  className={`mt-1.5 ${UI.input}`}
                />
              </div>

              {/* SUFFIX */}

              <div>
                <label className={UI.label}>Suffix</label>

                <input
                  type="text"
                  value={orderSuffix}
                  onChange={(e) => setOrderSuffix(e.target.value)}
                  className={`mt-1.5 ${UI.input}`}
                />
              </div>
            </div>

            <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
              Your order ID will appear as{" "}
              <span className="font-semibold text-ink">
                {orderPrefix}1001{orderSuffix}, {orderPrefix}1002{orderSuffix}, {orderPrefix}1003
                {orderSuffix}, ...
              </span>
            </p>
          </div>
        </section>

        {/* =====================================================
            ORDER PROCESSING
            ===================================================== */}

        <section className={UI.card}>
          <div className={UI.body}>
            <h2 className={UI.title}>Order processing</h2>

            <p className={UI.help}>Choose how orders are processed after payment.</p>

            <div className="mt-5">
              <p className={UI.label}>After an order has been paid</p>

              <div className="mt-3 space-y-3">
                {/* OPTION 1 */}

                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="radio"
                    name="fulfillment"
                    value="all"
                    checked={fulfillment === "all"}
                    onChange={() => setFulfillment("all")}
                    className="h-4 w-4"
                  />

                  <span className="text-sm leading-5 text-ink">
                    Automatically fulfill all of the order's line items
                  </span>
                </label>

                {/* OPTION 2 */}

                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="radio"
                    name="fulfillment"
                    value="gift_cards"
                    checked={fulfillment === "gift_cards"}
                    onChange={() => setFulfillment("gift_cards")}
                    className="h-4 w-4"
                  />

                  <span className="text-sm leading-5 text-ink">
                    Automatically fulfill only the gift cards of the order
                  </span>
                </label>

                {/* OPTION 3 */}

                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="radio"
                    name="fulfillment"
                    value="none"
                    checked={fulfillment === "none"}
                    onChange={() => setFulfillment("none")}
                    className="h-4 w-4"
                  />

                  <span className="text-sm leading-5 text-ink">
                    Don't fulfill any of the order's line items automatically
                  </span>
                </label>
              </div>
            </div>

            {/* ARCHIVE */}

            <div className="mt-7 border-t border-slate-200 pt-5">
              <p className={UI.label}>
                After an order has been fulfilled and paid, or when all items have been refunded
              </p>

              <label className="mt-4 flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={autoArchive}
                  onChange={(e) => setAutoArchive(e.target.checked)}
                  className="mt-1 h-4 w-4"
                />

                <div>
                  <p className={UI.label}>Automatically archive the order</p>

                  <p className={UI.help}>
                    The order will be removed from your list of open orders.
                  </p>
                </div>
              </label>
            </div>
          </div>
        </section>

        {/* =====================================================
            STORE ASSETS
            ===================================================== */}

        <section className={UI.card}>
          {sectionHead("Store assets")}

          <div className="divide-y divide-slate-200">
            {linkRow({
              icon: "columns",
              title: "Metafields",
              help: "Available in themes and configurable for Storefront API.",
              onClick: () => alert("Metafields clicked"),
            })}
            {linkRow({
              icon: "sparkle",
              title: "Brand",
              help: "Integrate brand assets across sales channels, themes and apps.",
              onClick: () => alert("Brand clicked"),
            })}
          </div>
        </section>

        {/* =====================================================
            RESOURCES
            ===================================================== */}

        <section className={UI.card}>
          {sectionHead("Resources")}

          <div className="divide-y divide-slate-200">
            {linkRow({
              icon: "history",
              title: "Change log",
              action: "View change log",
              onClick: () => alert("Change log clicked"),
            })}
            {linkRow({
              icon: "help-circle",
              title: "Help Center",
              action: "Get help",
              onClick: () => navigate("/admin/help"),
            })}
            {linkRow({
              icon: "briefcase",
              title: "Hire a Partner",
              action: "Hire a Partner",
              onClick: () => alert("Hire a Partner clicked"),
            })}
            {linkRow({
              icon: "keyboard",
              title: "Keyboard shortcuts",
              onClick: () => alert("Keyboard shortcuts clicked"),
            })}
            {linkRow({
              icon: "scroll-text",
              title: "Store activity log",
              onClick: () => alert("Store activity log clicked"),
            })}
          </div>
        </section>

        {/* DELETE STORE */}

        <section className="overflow-hidden rounded-2xl border border-red-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-base font-semibold leading-6 text-red-700">Delete store</h2>
              <p className={UI.help}>Closes this store and removes it from your account.</p>
            </div>
            <button
              type="button"
              onClick={handleDeleteStore}
              disabled={deleting || loading}
              className="h-10 shrink-0 rounded-lg bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
            >
              {deleting ? "Deleting…" : "Delete store"}
            </button>
          </div>
        </section>

        {/* BOTTOM SAVE */}

        <div className={`flex justify-end pb-8 ${isOwner ? "" : "hidden"}`}>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="h-10 rounded-lg bg-orange-600 px-6 text-sm font-semibold text-white transition hover:bg-orange-600/90 disabled:opacity-60"
          >
            {saveLabel}
          </button>
        </div>
      </fieldset>
    );
  };

  /* =========================================================
     BUSINESS DETAILS SECTION
     ========================================================= */

  const renderBusinessDetails = () => (
    <div className="space-y-6">
      <section className={UI.card}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span className={UI.iconBox}>
              <Building2 className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <h2 className={UI.title}>Business details</h2>
              <p className={UI.help}>
                Business entity and store registration details for your store.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleMenuClick("General")}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-ink transition hover:bg-slate-50"
          >
            Back to General
          </button>
        </div>

        <div className={UI.body}>
          {!storeId ? (
            <p className="text-sm text-slate-500">
              Select an active store to view business details.
            </p>
          ) : loading ? (
            <p className="text-sm text-slate-500">Loading business details…</p>
          ) : (
            <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">Business / Store name</dt>
                <dd className="mt-1 text-sm font-semibold text-ink">
                  {storeName || activeStore?.storeName || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Store handle</dt>
                <dd className="mt-1 font-mono text-sm text-ink">
                  {activeStore?.storeSlug || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Contact email</dt>
                <dd className="mt-1 text-sm text-ink">{email || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Phone number</dt>
                <dd className="mt-1 text-sm text-ink">
                  {phone ? `${phoneCountry.callingCode} ${phone}` : "—"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Store address</dt>
                <dd className="mt-1 text-sm text-ink">{address || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Country / Region</dt>
                <dd className="mt-1 text-sm text-ink">{backupRegion || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Store currency</dt>
                <dd className="mt-1 text-sm text-ink">{currency || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Time zone</dt>
                <dd className="mt-1 text-sm text-ink">{timeZone || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Store ID</dt>
                <dd className="mt-1 font-mono text-xs text-slate-600">{storeId}</dd>
              </div>
            </dl>
          )}
        </div>
      </section>
    </div>
  );

  /* =========================================================
     OTHER SETTINGS PLACEHOLDER
     ========================================================= */

  const renderOtherSection = () => {
    if (selectedSection === "Languages") return <LanguagesSettings />;
    if (selectedSection === "Metafields and metaobjects") return <MetafieldsSettings />;
    return (
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex min-h-[500px] items-center justify-center p-10">
          <div className="max-w-md text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-slate-100">
              <span className="text-slate-500">
                <SettingsIcon label={selectedSection} size={28} />
              </span>
            </div>

            <h2 className="mt-5 text-xl font-semibold text-ink">{selectedSection}</h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              The {selectedSection} settings page is not implemented yet. General settings are
              currently available.
            </p>

            <button
              type="button"
              onClick={() => setSelectedSection("General")}
              className="mt-5 rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600/90"
            >
              Back to General
            </button>
          </div>
        </div>
      </section>
    );
  };

  /* =========================================================
     MAIN PAGE
     ========================================================= */

  return (
    <div className="flex min-h-dvh flex-col bg-slate-100 text-ink lg:h-dvh lg:overflow-hidden">
      <AdminHeader />

      {/* =====================================================
          SETTINGS BODY
          ===================================================== */}

      <div className="flex flex-1 min-h-0 lg:overflow-hidden">
        <AdminSidebar />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:overflow-hidden">
          <div className="mx-auto flex w-full max-w-[1500px] flex-1 min-h-0 flex-col gap-5 px-4 py-5 sm:px-6 sm:py-7 lg:flex-row lg:gap-7">
            {/* =================================================
            LEFT SETTINGS SIDEBAR
            ================================================= */}

            {/* MOBILE SECTION TRIGGER: below lg, a single button replaces the sidebar-style menu
                box on the page and opens it as a slide-in drawer instead (same menu, icons and
                search as the desktop aside below — one list, shown two ways). */}
            <div className="shrink-0 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={mobileMenuOpen}
                className="flex h-12 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 text-left shadow-sm"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center text-ink">
                    <SettingsIcon label={selectedSection} />
                  </span>
                  <span className="truncate text-sm font-semibold text-ink">{selectedSection}</span>
                </span>
                <Icon name="more-horizontal" className="h-5 w-5 shrink-0 text-slate-500" />
              </button>
            </div>

            {mobileMenuOpen && (
              <div
                className="fixed inset-0 z-50 lg:hidden"
                role="dialog"
                aria-modal="true"
                aria-label="Settings menu"
              >
                <button
                  type="button"
                  aria-label="Close settings menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="absolute inset-0 bg-black/60"
                />
                <aside className="absolute inset-y-0 left-0 flex w-[300px] max-w-[85vw] flex-col overflow-hidden rounded-r-2xl bg-white shadow-2xl">
                  <div className="flex shrink-0 items-center justify-between border-b border-slate-200 p-4">
                    <h2 className="text-base font-semibold text-ink">Settings</h2>
                    <button
                      type="button"
                      aria-label="Close settings menu"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100"
                    >
                      <Icon name="x" className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="shrink-0 p-4">
                    <div className="flex h-10 items-center rounded-lg bg-slate-100 px-3">
                      <Search
                        className="mr-2 h-4 w-4 shrink-0 text-slate-500"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={settingsSearch}
                        onChange={(e) => setSettingsSearch(e.target.value)}
                        placeholder="Search"
                        style={{ outline: "none", boxShadow: "none" }}
                        className="w-full bg-transparent text-sm outline-none"
                      />
                      {settingsSearch && (
                        <button
                          type="button"
                          aria-label="Clear search"
                          title="Clear search"
                          onClick={() => setSettingsSearch("")}
                          className="ml-2 shrink-0 text-xs text-slate-400 hover:text-slate-600"
                        >
                          <Icon name="x" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <nav
                    className="min-h-0 flex-1 overflow-y-auto px-3 pb-5"
                    aria-label="Settings sections"
                  >
                    {filteredSettings.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          handleMenuClick(item.label);
                          setMobileMenuOpen(false);
                        }}
                        className={`mb-1 flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition ${
                          selectedSection === item.label
                            ? "bg-[rgba(24,24,27,0.06)] font-semibold text-ink"
                            : "text-slate-700 hover:bg-slate-50"
                        } ${item.nested ? "pl-10" : ""}`}
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                          <SettingsIcon label={item.label} />
                        </span>
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </nav>
                </aside>
              </div>
            )}

            <aside className="hidden min-h-0 w-[300px] shrink-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:flex lg:h-full">
              {/* STORE HEADER */}

              <div className="shrink-0 border-b border-slate-200 p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-base font-bold uppercase text-white">
                    {(activeStore?.storeName || "S").trim().charAt(0)}
                  </div>

                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold">
                      {activeStore?.storeName || "Store"}
                    </h2>

                    <p className="text-sm text-slate-500">Store settings</p>
                  </div>
                </div>
              </div>

              {/* SETTINGS SEARCH */}

              <div className="shrink-0 p-4">
                <div className="flex h-10 items-center rounded-lg bg-slate-100 px-3">
                  <Search
                    className="mr-2 h-4 w-4 shrink-0 text-slate-500"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />

                  <input
                    type="text"
                    value={settingsSearch}
                    onChange={(e) => setSettingsSearch(e.target.value)}
                    placeholder="Search"
                    style={{ outline: "none", boxShadow: "none" }}
                    className="w-full bg-transparent text-sm outline-none"
                  />
                  {settingsSearch && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      title="Clear search"
                      onClick={() => setSettingsSearch("")}
                      className="ml-2 shrink-0 text-xs text-slate-400 hover:text-slate-600"
                    >
                      <Icon name="x" className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* SETTINGS MENU */}

              <nav className="flex-1 min-h-0 overflow-y-auto px-3 pb-5">
                {filteredSettings.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleMenuClick(item.label)}
                    className={`mb-1 flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition ${
                      selectedSection === item.label
                        ? "bg-[rgba(24,24,27,0.06)] font-semibold text-ink"
                        : "text-slate-700 hover:bg-slate-50"
                    } ${item.nested ? "pl-10" : ""}`}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                      <SettingsIcon label={item.label} />
                    </span>

                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>
            </aside>

            {/* =================================================
            RIGHT CONTENT
            ================================================= */}

            <main className="min-w-0 flex-1 min-h-0 lg:h-full lg:overflow-y-auto lg:pb-8 admin-help-pad">
              {/* PAGE HEADER */}

              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <SettingsIcon label={selectedSection} size={22} />

                  <h1 className="text-xl font-semibold">{selectedSection}</h1>
                </div>

                {/* SAVE ONLY FOR GENERAL */}

                {selectedSection === "General" && isOwner && (
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving || loading}
                    className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600/90 disabled:opacity-60"
                  >
                    {saveLabel}
                  </button>
                )}
              </div>

              {/* =================================================
              CONTENT SWITCHING
              ================================================= */}

              {!sectionAllowed ? (
                <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
                  <h2 className="text-lg font-semibold text-ink">No access</h2>
                  <p className="mt-2 text-sm text-slate-500">
                    You don't have permission to view {selectedSection}. Ask the store owner to
                    update your role.
                  </p>
                </section>
              ) : selectedSection === "General" ? (
                renderGeneral()
              ) : selectedSection === "Business details" ? (
                renderBusinessDetails()
              ) : selectedSection === "Plan" ? (
                <PlanSettings />
              ) : selectedSection === "Billing" ? (
                <BillingSettings onOpenSection={handleMenuClick} />
              ) : selectedSection === "Payments" && isOwner ? (
                <PaymentsSettings />
              ) : selectedSection === "Shipping and delivery" ? (
                <ShippingSettings />
              ) : selectedSection === "Taxes and duties" ? (
                <TaxSettings />
              ) : selectedSection === "Users" ? (
                <UsersSettings />
              ) : selectedSection === "Roles" ? (
                <RolesSettings />
              ) : selectedSection === "Audit log" ? (
                <AuditLog />
              ) : selectedSection === "Notifications" ? (
                <NotificationsSettings />
              ) : selectedSection === "Checkout" ? (
                <CheckoutSettings onOpenSection={handleMenuClick} />
              ) : selectedSection === "Customer accounts" ? (
                <CustomerAccountsSettings onOpenSection={handleMenuClick} />
              ) : selectedSection === "Customer privacy" ? (
                <CustomerPrivacySettings onOpenSection={handleMenuClick} />
              ) : selectedSection === "Policies" ? (
                <PoliciesSettings />
              ) : selectedSection === "Domains" ? (
                <DomainsSettings />
              ) : selectedSection === "API keys" ? (
                <ApiKeysSettings />
              ) : selectedSection === "Locations" ? (
                <LocationsSettings />
              ) : selectedSection === "Markets" ? (
                <MarketsSettings onOpenSection={handleMenuClick} />
              ) : selectedSection === "Apps" ? (
                <AppsSettings onOpenSection={handleMenuClick} />
              ) : selectedSection === "Sales channels" ? (
                <SalesChannelsSettings onOpenSection={handleMenuClick} />
              ) : selectedSection === "Customer events" ? (
                <CustomerEventsSettings onOpenSection={handleMenuClick} />
              ) : (
                renderOtherSection()
              )}
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}
