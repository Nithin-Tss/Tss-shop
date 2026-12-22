import { Wordmark } from "@/components/Brand";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Search,
  X,
  PanelLeft,
  ChevronDown,
  Check,
  LayoutGrid,
  Plus,
  User,
  Settings,
  LogOut,
  Bell,
  Menu,
  Home,
  Inbox,
  Tag,
  Users,
  BookOpen,
  Package,
  ClipboardList,
  ArrowLeftRight,
  Gift,
  FileText,
  BarChart2,
  TrendingUp,
  BadgePercent,
  Truck,
  Store,
  Palette,
  Image as ImageIcon,
  LayoutTemplate,
  PenTool,
  Box,
  SquareMenu,
  MapPin,
  ShieldAlert,
  Headphones,
} from "lucide-react";
import { AssistantButton, AssistantPanel } from "@/components/AssistantPanel";
import HelpWidget from "@/components/HelpWidget";
import {
  apiDelete,
  apiGet,
  apiRequest,
  forgetAdminReturn,
  logout as endSession,
  restoreAdminScroll,
} from "@/lib/api";
import {
  ONBOARDING_PATH,
  can,
  getActiveStore,
  setActiveStore,
  setStores,
  storeCan,
  useSession,
} from "@/lib/auth";
import { useAppsCatalog } from "@/lib/featureFlags";

const BASE = "/admin/online-store";

// Settings sections reachable from the search box (mirrors settingsMenu in AdminSettings.jsx)
const SETTINGS_SEARCH_SECTIONS = [
  "General",
  "Plan",
  "Billing",
  "Users",
  "Roles",
  "Audit log",
  "Payments",
  "Checkout",
  "Customer accounts",
  "Shipping and delivery",
  "Taxes and duties",
  "Locations",
  "Markets",
  "Apps",
  "API keys",
  "Sales channels",
  "Domains",
  "Customer events",
  "Notifications",
  "Metafields and metaobjects",
  "Languages",
  "Customer privacy",
  "Policies",
];

// Line icons (shapes from the Lucide set, ISC licence), all drawn at one size, stroke and colour.
// Exported so page titles, breadcrumbs and empty states use the exact same icon as the sidebar item.
export const navIcons = {
  home: (
    <>
      <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
      <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </>
  ),
  orders: (
    <>
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </>
  ),
  products: (
    <>
      <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
      <circle cx="7.5" cy="7.5" r="1" fill="currentColor" />
    </>
  ),
  customers: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  catalogues: (
    <>
      <path d="M12 7v14" />
      <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
    </>
  ),
  inventory: (
    <>
      <path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" />
      <path d="M12 22V12" />
      <path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7" />
      <path d="m7.5 4.27 9 5.15" />
    </>
  ),
  purchase_orders: (
    <>
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <rect width="8" height="4" x="8" y="2" rx="1" />
      <path d="m9 14 3 3 3-3" />
      <path d="M12 10v7" />
    </>
  ),
  transfers: (
    <>
      <path d="m16 3 4 4-4 4" />
      <path d="M20 7H4" />
      <path d="m8 21-4-4 4-4" />
      <path d="M4 17h16" />
    </>
  ),
  gift_cards: (
    <>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13" />
      <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
    </>
  ),
  content: (
    <>
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M10 9H8M16 13H8M16 17H8" />
    </>
  ),
  overview: (
    <>
      <rect width="7" height="9" x="3" y="3" rx="1" />
      <rect width="7" height="5" x="14" y="3" rx="1" />
      <rect width="7" height="9" x="14" y="12" rx="1" />
      <rect width="7" height="5" x="3" y="16" rx="1" />
    </>
  ),
  reports: (
    <>
      <path d="M3 3v16a2 2 0 0 0 2 2h16" />
      <path d="M18 17V9M13 17V5M8 17v-3" />
    </>
  ),
  analytics: (
    <>
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </>
  ),
  discounts: (
    <>
      <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
      <path d="m15 9-6 6M9 9h.01M15 15h.01" />
    </>
  ),
  shipping: (
    <>
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
      <path d="M15 18H9" />
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" />
      <circle cx="7" cy="18" r="2" />
    </>
  ),
  store: (
    <>
      <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
      <path d="M2 7h20" />
      <path d="M22 7v3a2 2 0 0 1-2 2 2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7" />
    </>
  ),
  themes: (
    <>
      <circle cx="13.5" cy="6.5" r="1" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r="1" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r="1" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r="1" fill="currentColor" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
    </>
  ),
  media: (
    <>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
    </>
  ),
  pages: (
    <>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M3 9h18M9 21V9" />
    </>
  ),
  blog: (
    <>
      <path d="M12 20h9" />
      <path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z" />
    </>
  ),
  apps: (
    <>
      <rect width="7" height="7" x="14" y="3" rx="1" />
      <path d="M10 21V8a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1H3" />
    </>
  ),
  settings: (
    <>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  menus: (
    <>
      <rect width="18" height="14" x="3" y="5" rx="2" />
      <line x1="7" y1="9" x2="17" y2="9" />
      <line x1="7" y1="13" x2="13" y2="13" />
    </>
  ),
  location: (
    <>
      <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  platform: (
    <>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="M12 8v5" />
      <path d="M12 16h.01" />
    </>
  ),
  support: (
    <>
      <path d="M3 14v-2a9 9 0 0 1 18 0v2" />
      <path d="M21 15a2 2 0 0 1-2 2h-1v-5h1a2 2 0 0 1 2 2Z" />
      <path d="M3 15a2 2 0 0 0 2 2h1v-5H5a2 2 0 0 0-2 2Z" />
      <path d="M18 17v1a3 3 0 0 1-3 3h-2" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
};

const NAV_ICON_COMPONENTS = {
  home: Home,
  orders: Inbox,
  products: Tag,
  customers: Users,
  catalogues: BookOpen,
  inventory: Package,
  purchase_orders: ClipboardList,
  transfers: ArrowLeftRight,
  gift_cards: Gift,
  content: FileText,
  overview: LayoutGrid,
  reports: BarChart2,
  analytics: TrendingUp,
  discounts: BadgePercent,
  shipping: Truck,
  store: Store,
  themes: Palette,
  media: ImageIcon,
  pages: LayoutTemplate,
  blog: PenTool,
  apps: Box,
  settings: Settings,
  menus: SquareMenu,
  location: MapPin,
  platform: ShieldAlert,
  support: Headphones,
  chevron: ChevronDown,
};

export function NavIcon({ name, className = "h-[18px] w-[18px]" }) {
  const Comp = NAV_ICON_COMPONENTS[name];
  if (Comp) {
    return <Comp className={`shrink-0 ${className}`} strokeWidth={1.75} aria-hidden="true" />;
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {navIcons[name]}
    </svg>
  );
}

// Top-of-page message (success / error / info). Inline colours on purpose: theme.css remaps green classes.
// Success and info close themselves after ~5s; errors stay until the X is pressed.
const TOP_MESSAGE_STYLES = {
  success: { background: "#f0fdf4", borderColor: "#86efac", color: "#166534" },
  error: { background: "#fef2f2", borderColor: "#fca5a5", color: "#991b1b" },
  info: { background: "#eff6ff", borderColor: "#93c5fd", color: "#1e40af" },
};

export function TopMessage({
  kind = "info",
  onClose,
  autoDismiss = true,
  children,
  className = "mb-4",
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (kind === "error" || !autoDismiss || !closeRef.current) return undefined;
    const t = setTimeout(() => closeRef.current && closeRef.current(), 5000);
    return () => clearTimeout(t);
  }, [kind, autoDismiss, children]);
  const s = TOP_MESSAGE_STYLES[kind] || TOP_MESSAGE_STYLES.info;
  const svg = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
    style: { flexShrink: 0 },
  };
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={className}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "14px 18px",
        borderRadius: 12,
        border: `1px solid ${s.borderColor}`,
        background: s.background,
        color: s.color,
        fontSize: 15,
        fontWeight: 600,
      }}
    >
      {kind === "success" && (
        <svg {...svg}>
          <circle cx="12" cy="12" r="10" />
          <path d="m8 12.5 3 3 5-6" />
        </svg>
      )}
      {kind === "error" && (
        <svg {...svg}>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v5" />
          <path d="M12 16.5h.01" />
        </svg>
      )}
      {kind === "info" && (
        <svg {...svg}>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 11v5" />
          <path d="M12 7.5h.01" />
        </svg>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close message"
          style={{
            background: "transparent",
            border: 0,
            color: "inherit",
            cursor: "pointer",
            padding: 4,
            lineHeight: 0,
            flexShrink: 0,
          }}
        >
          <svg {...svg} width={24} height={24}>
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}

// The same icon next to a page title: 22px, in the title's own colour
export function PageIcon({ name }) {
  return <NavIcon name={name} className="h-[22px] w-[22px]" />;
}

// Grouped under small section labels; order and routes are unchanged.
// `match` lists the route prefixes that count as "this item" (e.g. /customers/new -> Customers)
// `permission`: hidden unless the user's role in the store allows it (see can() in lib/auth.js)
const menuGroups = [
  {
    label: "Main",
    items: [
      { icon: "home", label: "Home", href: `${BASE}/home` },
      {
        icon: "orders",
        label: "Orders",
        href: `${BASE}/orders`,
        permission: "orders.view",
        children: [
          { label: "Drafts", href: `${BASE}/orders/drafts`, permission: "draft_orders.view" },
          { label: "Abandoned checkouts", href: `${BASE}/orders/abandoned-checkouts` },
        ],
      },
      {
        icon: "products",
        label: "Products",
        href: `${BASE}/products`,
        match: [
          `${BASE}/products`,
          `${BASE}/collections`,
          `${BASE}/inventory`,
          `${BASE}/purchase-orders`,
          `${BASE}/transfers`,
          `${BASE}/gift-cards`,
        ],
        permission: "products.view",
        children: [
          { label: "Collections", href: `${BASE}/collections` },
          { label: "Inventory", href: `${BASE}/inventory`, permission: "inventory.view" },
          {
            label: "Purchase orders",
            href: `${BASE}/purchase-orders`,
            permission: "products.view",
          },
          { label: "Transfers", href: `${BASE}/transfers`, permission: "products.view" },
          { label: "Gift cards", href: `${BASE}/gift-cards`, permission: "products.view" },
        ],
      },
      {
        icon: "customers",
        label: "Customers",
        href: `${BASE}/customers`,
        permission: "customers.view",
      },
    ],
  },
  {
    label: "Store",
    items: [
      {
        icon: "catalogues",
        label: "Catalogues",
        href: `${BASE}/catalogues`,
        permission: "products.view",
      },
      {
        icon: "content",
        label: "Menus",
        href: `${BASE}/content/menus`,
        match: [`${BASE}/content`, `${BASE}/menus`],
      },
    ],
  },
  {
    label: "Insights",
    items: [
      { icon: "overview", label: "Overview", href: `${BASE}/overview`, permission: "reports.view" },
      { icon: "reports", label: "Reports", href: `${BASE}/reports`, permission: "reports.view" },
      {
        icon: "analytics",
        label: "Analytics",
        href: `${BASE}/analytics`,
        permission: "reports.view",
        children: [
          { label: "Live View", href: `${BASE}/analytics/live`, permission: "reports.view" },
        ],
      },
    ],
  },
  {
    label: "Marketing & delivery",
    items: [
      {
        icon: "discounts",
        label: "Discounts",
        href: `${BASE}/discounts`,
        permission: "discounts.view",
      },
    ],
  },
];

const onlineStoreItems = [
  { icon: "pages", label: "Pages", href: `${BASE}/pages`, permission: "themes.manage" },
  { icon: "blog", label: "Blog Posts", href: `${BASE}/blog-posts`, permission: "themes.manage" },
  { icon: "media", label: "Media", href: `${BASE}/media`, permission: "themes.manage" },
];

const isUnder = (path, prefix) => path === prefix || path.startsWith(`${prefix}/`);

function matches(path, item) {
  if (!item.href) return false;
  if (item.exact) return path === item.href;
  return (item.match || [item.href]).some((prefix) => isUnder(path, prefix));
}

// Dark rail, like the Shopify admin: a near-black surface, soft grey text, and an inset "pill" on the active row.
// Rows carry `group-data-[collapsed=true]/nav:` variants so the same markup works as a full sidebar or an icon rail.

// One row style for every item: 40px tall, icon + label on the same vertical line
const rowClass = (active) =>
  `group relative flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium transition-[background-color,color,box-shadow] duration-150 group-data-[collapsed=true]/nav:justify-center group-data-[collapsed=true]/nav:px-0 ${
    active
      ? "bg-orange-600 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09),0_1px_2px_rgba(24,24,27,0.6)]"
      : "text-white/70 hover:bg-white/[0.06] hover:text-white"
  }`;

// Text-only sub links (Drafts, Collections), lined up under the parent's label
const subRowClass = (active) =>
  `flex h-9 items-center rounded-lg px-3 text-sm font-medium transition-colors duration-150 ${
    active ? "bg-orange-600 text-white" : "text-white/55 hover:bg-white/[0.06] hover:text-white"
  }`;

// Smooth open/close for nested items; closed content can't be tabbed into
function Collapse({ open, children }) {
  return (
    <div
      className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"} group-data-[collapsed=true]/nav:hidden`}
      inert={!open}
    >
      <div className="overflow-hidden">{children}</div>
    </div>
  );
}

function ChevronIcon({ open }) {
  return (
    <NavIcon
      name="chevron"
      className={`h-4 w-4 text-white/55 transition-transform duration-200 group-hover:text-white ${open ? "rotate-0" : "-rotate-90"}`}
    />
  );
}

// Hidden in the icon rail: the label is the row's only text
function Label({ children }) {
  return <span className={`truncate group-data-[collapsed=true]/nav:hidden`}>{children}</span>;
}

function SectionLabel({ children }) {
  return (
    <p
      className={`px-3 pb-1.5 text-[13px] font-medium text-white/45 group-data-[collapsed=true]/nav:sr-only`}
    >
      {children}
    </p>
  );
}

function MenuItem({ item, path }) {
  const childActive = (item.children || []).some((child) => isUnder(path, child.href));
  const active = matches(path, item);
  const [open, setOpen] = useState(childActive);

  // Auto-expand when a child becomes active (adjust state during render, not in an effect).
  const [prevChildActive, setPrevChildActive] = useState(childActive);
  if (childActive !== prevChildActive) {
    setPrevChildActive(childActive);
    if (childActive) setOpen(true);
  }

  return (
    <div>
      <div className={rowClass(active)}>
        <Link
          to={item.href}
          title={item.label}
          aria-current={active ? "page" : undefined}
          className={`flex h-full flex-1 items-center gap-3 group-data-[collapsed=true]/nav:justify-center`}
        >
          <NavIcon name={item.icon} />
          <Label>{item.label}</Label>
        </Link>

        {item.badge && (
          <span
            className={`rounded-md bg-white/10 px-2 py-px text-xs font-semibold leading-5 text-white group-data-[collapsed=true]/nav:hidden`}
          >
            {item.badge}
          </span>
        )}
        {item.children && (
          <button
            type="button"
            aria-label={open ? `Collapse ${item.label}` : `Expand ${item.label}`}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className={`-mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/10 group-data-[collapsed=true]/nav:hidden`}
          >
            <ChevronIcon open={open} />
          </button>
        )}
      </div>

      {item.children && (
        <Collapse open={open}>
          <div className="ml-[21px] mt-0.5 space-y-0.5 border-l border-white/10 pl-[18px]">
            {item.children.map((child) => (
              <Link
                key={child.href}
                to={child.href}
                className={subRowClass(isUnder(path, child.href))}
              >
                {child.label}
              </Link>
            ))}
          </div>
        </Collapse>
      )}
    </div>
  );
}

// Every admin page renders its own sidebar, so it remounts on each route change;
// its scroll position is kept here and put back before the browser paints.
const SIDEBAR_SCROLL_KEY = "admin-sidebar-scroll";
const SIDEBAR_COLLAPSED_KEY = "admin-sidebar-collapsed";

function readSidebarScroll() {
  try {
    return Number(window.sessionStorage.getItem(SIDEBAR_SCROLL_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveSidebarScroll(top) {
  try {
    window.sessionStorage.setItem(SIDEBAR_SCROLL_KEY, String(Math.round(top)));
  } catch {}
}

function readCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function saveCollapsed(value) {
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, value ? "1" : "0");
  } catch {}
}

function useSidebarScroll(navRef, path) {
  // Restore instantly on mount: the nav has `scroll-smooth`, so plain scrollTop would animate from the top
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (nav) nav.scrollTo({ top: readSidebarScroll(), behavior: "instant" });
  }, [navRef]);

  // Then make sure the active item is visible, scrolling only as far as needed (never back to the top)
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector('[aria-current="page"]');
    if (!active) return;

    const navBox = nav.getBoundingClientRect();
    const itemBox = active.getBoundingClientRect();
    const margin = 8;

    if (itemBox.top < navBox.top + margin) {
      nav.scrollTo({ top: nav.scrollTop + itemBox.top - navBox.top - margin, behavior: "smooth" });
    } else if (itemBox.bottom > navBox.bottom - margin) {
      nav.scrollTo({
        top: nav.scrollTop + itemBox.bottom - navBox.bottom + margin,
        behavior: "smooth",
      });
    }
  }, [navRef, path]);
}

const ADMIN_NAV_EVENT = "admin:toggle-nav";

// The brand: the cream "T." tile on the dark rail, with the TSS Shop name beside it while the rail is expanded
function BrandMark({ to }) {
  return (
    <Link to={to} aria-label="TSS Shop home" className="flex shrink-0 items-center text-[15px]">
      <Wordmark
        tone="paper"
        serif={false}
        markSize={32}
        textClassName="group-data-[collapsed=true]/nav:hidden"
      />
    </Link>
  );
}

function NavSearch({ inputRef, query, setQuery, onSubmit, collapsed, onExpand }) {
  if (collapsed) {
    return (
      <button
        type="button"
        aria-label="Search"
        title="Search"
        onClick={onExpand}
        className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-brand-gold-400/90 transition duration-150 hover:border-brand-gold-500/50 hover:bg-white/[0.08] hover:text-brand-gold-400"
      >
        <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    );
  }

  return (
    <label className="group flex h-9 w-full items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-3 transition duration-150 hover:border-brand-gold-500/50 hover:bg-white/[0.07] focus-within:border-brand-gold-400 focus-within:bg-white/[0.08]">
      <Search
        className="h-4 w-4 shrink-0 text-brand-gold-400/85 transition group-hover:text-brand-gold-400 group-focus-within:text-brand-gold-400"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="text"
        value={query}
        placeholder="Search"
        aria-label="Search the admin"
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit();
          if (e.key === "Escape") {
            setQuery("");
            e.currentTarget.blur();
          }
        }}
        style={{ outline: "none", boxShadow: "none" }}
        className="w-full min-w-0 bg-transparent text-[13.5px] text-white/95 outline-none placeholder:text-white/50"
      />
      {query ? (
        <button
          type="button"
          aria-label="Clear search"
          title="Clear search"
          onClick={() => {
            setQuery("");
            inputRef?.current?.focus();
          }}
          className="shrink-0 rounded p-0.5 text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      ) : null}
    </label>
  );
}

export default function AdminSidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const path = pathname.replace(/\/+$/, "") || "/";

  const storeHomeActive = path === BASE;
  const onlineStoreActive = storeHomeActive || onlineStoreItems.some((item) => matches(path, item));
  const [onlineStoreOpen, setOnlineStoreOpen] = useState(true);
  const [appsOpen, setAppsOpen] = useState(false);
  const appsCatalog = useAppsCatalog();
  const installedApps = appsCatalog.filter((app) => app.installed);
  const helpActive = isUnder(path, "/admin/help");
  const settingsActive = isUnder(path, `${BASE}/settings`);
  const asideRef = useRef(null);
  const navRef = useRef(null);
  const searchRef = useRef(null);
  const session = useSession();
  const allowed = (item) => !item.permission || can(session, item.permission);

  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [query, setQuery] = useState("");

  const setRail = (value) => {
    setCollapsed(value);
    saveCollapsed(value);
  };

  useSidebarScroll(navRef, path);

  // Remember the path the drawer was opened on: navigating elsewhere closes it
  const [openOn, setOpenOn] = useState(null);
  const mobileOpen = openOn === path;
  const setMobileOpen = (v) => setOpenOn(v ? path : null);

  // The header's menu button (below md) opens the sidebar as a drawer
  useEffect(() => {
    const toggle = () => setOpenOn((cur) => (cur === path ? null : path));
    window.addEventListener(ADMIN_NAV_EVENT, toggle);
    return () => window.removeEventListener(ADMIN_NAV_EVENT, toggle);
  }, [path]);

  // Escape closes the drawer
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  // Prevent wheel scrolling over non-scrollable sidebar areas (e.g. Help, Settings, header/footer)
  // or at nav scroll boundaries from chaining to the main page.
  useEffect(() => {
    const aside = asideRef.current;
    if (!aside) return undefined;

    const onWheel = (e) => {
      if (e.ctrlKey || e.deltaY === 0) return;

      let el = e.target instanceof Element ? e.target : null;
      while (el && el !== aside) {
        const overflowY = window.getComputedStyle(el).overflowY;
        if ((overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight) {
          const canScrollUp = e.deltaY < 0 && el.scrollTop > 0;
          const canScrollDown =
            e.deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1;
          if (canScrollUp || canScrollDown) {
            return;
          }
        }
        el = el.parentElement;
      }

      e.preventDefault();
    };

    aside.addEventListener("wheel", onWheel, { passive: false });
    return () => aside.removeEventListener("wheel", onWheel);
  }, []);

  // Cmd/Ctrl+K jumps to the search box (opening the rail first if it is collapsed)
  useEffect(() => {
    const onKey = (e) => {
      if (!((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) return;
      if (!window.matchMedia("(min-width: 1024px)").matches) return;
      e.preventDefault();
      if (collapsed) {
        setCollapsed(false);
        saveCollapsed(false);
        requestAnimationFrame(() => searchRef.current?.focus());
      } else {
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [collapsed]);

  // Every page the user may open, flattened for the search box
  const searchable = [
    ...menuGroups.flatMap((group) =>
      group.items
        .filter(allowed)
        .flatMap((item) => [
          { label: item.label, icon: item.icon, href: item.href },
          ...(item.children || [])
            .filter(allowed)
            .map((child) => ({ label: child.label, icon: item.icon, href: child.href })),
        ])
    ),
    { label: "Online Store", icon: "store", href: BASE },
    ...onlineStoreItems
      .filter((item) => item.href && allowed(item))
      .map((item) => ({ label: item.label, icon: item.icon, href: item.href })),
    { label: "Apps", icon: "apps", href: "/admin/apps" },
    { label: "Browse apps", icon: "apps", href: "/admin/apps", keywords: ["browser"] },
    ...installedApps.map((app) => ({ label: app.name, icon: "apps", href: "/admin/apps" })),
    { label: "Settings", icon: "settings", href: `${BASE}/settings` },
    ...SETTINGS_SEARCH_SECTIONS.map((name) => ({
      label: `Settings: ${name}`,
      icon: "settings",
      href: `${BASE}/settings?section=${encodeURIComponent(name)}`,
    })),
  ];
  const needle = query.trim().toLowerCase();
  const results = needle
    ? searchable.filter(
        (r) =>
          r.label.toLowerCase().includes(needle) ||
          r.keywords?.some((kw) => kw.toLowerCase().includes(needle))
      )
    : null;

  const go = (href) => {
    setQuery("");
    navigate(href);
  };

  const renderPanel = (drawer) => (
    <div data-collapsed={!drawer && collapsed} className="group/nav flex h-full flex-col">
      {/* BRAND + COLLAPSE */}
      <div
        className={`flex items-center justify-between overflow-hidden px-4 pb-3 pt-4 group-data-[collapsed=true]/nav:flex-col group-data-[collapsed=true]/nav:gap-3 group-data-[collapsed=true]/nav:px-0`}
      >
        <BrandMark to={`${BASE}/home`} />
        <button
          type="button"
          aria-label={drawer ? "Close menu" : collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={drawer ? "Close menu" : collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => (drawer ? setMobileOpen(false) : setRail(!collapsed))}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          {drawer ? (
            <X className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <PanelLeft className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="px-3 pb-3">
        <NavSearch
          inputRef={drawer ? undefined : searchRef}
          query={query}
          setQuery={setQuery}
          onSubmit={() => results?.[0] && go(results[0].href)}
          collapsed={!drawer && collapsed}
          onExpand={() => {
            setRail(false);
            requestAnimationFrame(() => searchRef.current?.focus());
          }}
        />
      </div>

      <nav
        ref={drawer ? undefined : navRef}
        onScroll={drawer ? undefined : (e) => saveSidebarScroll(e.currentTarget.scrollTop)}
        aria-label="Admin"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-smooth px-3 pb-4 [scrollbar-color:rgba(255,255,255,0.14)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/15"
      >
        {results ? (
          <div className="space-y-0.5">
            <SectionLabel>Results</SectionLabel>
            {results.length === 0 && (
              <p className="px-3 py-2 text-sm text-white/45">Nothing matches "{query.trim()}".</p>
            )}
            {results.map((r) => (
              <Link
                key={`${r.href}-${r.label}`}
                to={r.href}
                onClick={() => setQuery("")}
                className={rowClass(false)}
              >
                <NavIcon name={r.icon} />
                <Label>{r.label}</Label>
              </Link>
            ))}
          </div>
        ) : (
          <>
            {menuGroups.map((group, index) => {
              const items = group.items.filter(allowed).map((item) => {
                const children = item.children?.filter(allowed);
                // No visible children: no expand chevron either
                return item.children
                  ? { ...item, children: children.length ? children : undefined }
                  : item;
              });
              if (!items.length) return null;

              return (
                <div
                  key={group.label}
                  className={`${index === 0 ? "" : "pt-5"} group-data-[collapsed=true]/nav:pt-3 group-data-[collapsed=true]/nav:first:pt-0`}
                >
                  {/* The first group is the app's core, so it needs no heading */}
                  {index > 0 && <SectionLabel>{group.label}</SectionLabel>}
                  <div className="space-y-0.5">
                    {items.map((item) => (
                      <MenuItem key={item.label} item={item} path={path} />
                    ))}
                  </div>
                </div>
              );
            })}

            {/* SALES CHANNELS */}
            <div className={`pt-5 group-data-[collapsed=true]/nav:pt-3`}>
              <SectionLabel>Sales channels</SectionLabel>

              <div className="space-y-0.5">
                <div className="relative">
                  <Link
                    to={BASE}
                    title="Online Store"
                    aria-current={storeHomeActive ? "page" : undefined}
                    className={`${rowClass(storeHomeActive)} pr-11 group-data-[collapsed=true]/nav:pr-0 ${onlineStoreActive ? "text-white" : ""}`}
                  >
                    <NavIcon name="store" />
                    <span className={`flex-1 truncate group-data-[collapsed=true]/nav:hidden`}>
                      Online Store
                    </span>
                  </Link>
                  <button
                    type="button"
                    aria-label="Toggle Online Store menu"
                    aria-expanded={onlineStoreOpen}
                    onClick={() => setOnlineStoreOpen((v) => !v)}
                    className={`group absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg hover:bg-white/10 group-data-[collapsed=true]/nav:hidden`}
                  >
                    <ChevronIcon open={onlineStoreOpen} />
                  </button>
                </div>

                <Collapse open={onlineStoreOpen}>
                  <div className="space-y-0.5 pl-4">
                    {onlineStoreItems.filter(allowed).map((item) => (
                      <Link
                        key={item.label}
                        to={item.href}
                        aria-current={matches(path, item) ? "page" : undefined}
                        className={rowClass(matches(path, item))}
                      >
                        <NavIcon name={item.icon} />
                        <Label>{item.label}</Label>
                      </Link>
                    ))}
                  </div>
                </Collapse>

                <button
                  type="button"
                  title="Apps"
                  aria-expanded={appsOpen}
                  onClick={() => setAppsOpen((v) => !v)}
                  className={rowClass(false)}
                >
                  <NavIcon name="apps" />
                  <span className={`flex-1 truncate group-data-[collapsed=true]/nav:hidden`}>
                    Apps
                  </span>
                  <span className={"group-data-[collapsed=true]/nav:hidden"}>
                    <ChevronIcon open={appsOpen} />
                  </span>
                </button>

                <Collapse open={appsOpen}>
                  <div className="space-y-0.5 pl-4">
                    {installedApps.length === 0 ? (
                      <p className="py-2 pl-[26px] pr-3 text-xs text-white/45">
                        No apps installed yet.
                      </p>
                    ) : (
                      installedApps.map((app) => (
                        <Link
                          key={app.key}
                          to="/admin/apps"
                          aria-current={path === "/admin/apps" ? "page" : undefined}
                          className={rowClass(path === "/admin/apps")}
                        >
                          <Label>{app.name}</Label>
                        </Link>
                      ))
                    )}
                    <Link to="/admin/apps" className={`${rowClass(false)} text-white/60`}>
                      <Label>Browse apps</Label>
                    </Link>
                  </div>
                </Collapse>
              </div>
            </div>
          </>
        )}
      </nav>

      {/* SETTINGS + ACCOUNT */}
      <div className="border-t border-brand-gold-500/20 bg-white/[0.03] px-3 pb-3 pt-2.5">
        <div className="space-y-1.5">
          <Link
            to="/admin/help"
            title="Help"
            aria-current={helpActive ? "page" : undefined}
            className={`flex h-9 w-full items-center gap-2.5 rounded-lg border px-2.5 text-[13.5px] font-medium transition duration-150 group-data-[collapsed=true]/nav:mx-auto group-data-[collapsed=true]/nav:h-9 group-data-[collapsed=true]/nav:w-9 group-data-[collapsed=true]/nav:justify-center group-data-[collapsed=true]/nav:px-0 ${
              helpActive
                ? "border-white/20 bg-white/[0.12] text-white"
                : "border-white/[0.08] bg-white/[0.03] text-white/85 hover:border-white/15 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            <NavIcon name="support" />
            <Label>Help</Label>
          </Link>
          <Link
            to={`${BASE}/settings`}
            title="Settings"
            aria-current={settingsActive ? "page" : undefined}
            className={`group/settings flex h-9 w-full items-center gap-2.5 rounded-lg border px-2.5 text-[13.5px] font-medium transition duration-150 group-data-[collapsed=true]/nav:mx-auto group-data-[collapsed=true]/nav:h-9 group-data-[collapsed=true]/nav:w-9 group-data-[collapsed=true]/nav:justify-center group-data-[collapsed=true]/nav:px-0 ${
              settingsActive
                ? "border-brand-gold-400/60 bg-brand-gold-500/[0.20] text-white"
                : "border-brand-gold-500/25 bg-brand-gold-500/[0.08] text-white/95 hover:border-brand-gold-500/45 hover:bg-brand-gold-500/[0.14] hover:text-white"
            }`}
          >
            <span
              className={`flex shrink-0 items-center justify-center transition ${
                settingsActive
                  ? "text-brand-gold-400"
                  : "text-brand-gold-400/90 group-hover/settings:text-brand-gold-400"
              }`}
            >
              <NavIcon name="settings" />
            </span>
            <Label>Settings</Label>
          </Link>
        </div>

        <div className="mt-2.5 flex items-center gap-1 border-t border-white/[0.08] pt-2.5 group-data-[collapsed=true]/nav:flex-col group-data-[collapsed=true]/nav:gap-2">
          <div className="min-w-0 flex-1 group-data-[collapsed=true]/nav:flex-none">
            <StoreSwitcher variant="rail" collapsed={!drawer && collapsed} />
          </div>
          <AssistantButton />
          <NotificationsButton />
          <ProfileMenu variant="rail" />
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Sticky and pinned to the viewport's own height, with `self-start` so the page layout's flex row
          can never stretch it to match a taller main column (that stretching is what let it scroll away). */}
      <aside
        ref={asideRef}
        className={`sticky top-0 z-30 hidden h-screen shrink-0 self-start overscroll-contain bg-ink text-white select-none transition-[width] duration-200 ease-out lg:block ${
          collapsed ? "w-[76px]" : "w-[264px]"
        }`}
        style={{ position: "sticky", top: 0, height: "100dvh", alignSelf: "flex-start" }}
      >
        {renderPanel(false)}
        {/* Rounds the content's top-left corner, so the page looks like a sheet laid on the rail */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 top-0 h-4 w-4 [background:radial-gradient(circle_at_100%_100%,transparent_16px,#111827_16.5px)]"
        />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/60"
          />
          <aside className="absolute inset-y-0 left-0 w-[290px] max-w-[85vw] bg-ink text-white shadow-2xl select-none">
            {renderPanel(true)}
          </aside>
        </div>
      )}
      {/* The assistant (dev only, and only for members who may read some data): one panel per page */}
      <AssistantPanel />
      {/* The Help chat (flag help_assistant): replaces the assistant above, which hides itself while it is on */}
      <HelpWidget />
    </>
  );
}

// Closes a dropdown on an outside click or Escape
function useDismiss(ref, open, close) {
  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => !ref.current?.contains(e.target) && close();
    const handleKey = (e) => e.key === "Escape" && close();
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [ref, open, close]);
}

function StoreAvatar({ name, size = "h-7 w-7 text-xs", className = "" }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-lg font-bold uppercase ${
        className || "bg-violet-600 text-white"
      } ${size}`}
    >
      {(name || "S").trim().charAt(0)}
    </span>
  );
}

const storeStatus = (store) => (store.status === "live" ? "Live" : "Draft");

// "All stores": every store with its status, plus rename and delete for owners
function StoresDialog({ stores, activeId, onClose }) {
  const navigate = useNavigate();
  const [editingId, setEditingId] = useState(null);
  const [draftName, setDraftName] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const handleKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const startRename = (store) => {
    setEditingId(store.storeId);
    setDraftName(store.storeName);
    setError("");
  };

  const saveRename = async (store) => {
    const name = draftName.trim();
    if (!name) return setError("Store name can't be empty.");
    if (name === store.storeName) return setEditingId(null);

    setBusyId(store.storeId);
    setError("");
    try {
      const updated = await apiRequest(`/api/v1/stores/${store.storeId}/`, {
        method: "PATCH",
        body: { storeName: name },
      });
      setStores(
        stores.map((s) =>
          s.storeId === store.storeId ? { ...s, storeName: updated.storeName } : s
        )
      );
      setEditingId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (store) => {
    const ok = window.confirm(
      `Delete "${store.storeName}"?\n\nThe store will be closed and removed from your account. This can't be undone.`
    );
    if (!ok) return;

    setBusyId(store.storeId);
    setError("");
    const res = await apiDelete(`/api/v1/stores/${store.storeId}/`);
    setBusyId(null);

    if (!res.ok) return setError(res.error);

    const remaining = stores.filter((s) => s.storeId !== store.storeId);
    setStores(remaining);
    if (!remaining.length) navigate(`${ONBOARDING_PATH}?new=1`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="all-stores-title"
        className="w-full max-w-[560px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="all-stores-title" className="text-base font-semibold text-ink">
              All stores
            </h2>
            <p className="text-sm text-slate-600">
              {stores.length} {stores.length === 1 ? "store" : "stores"} on your account
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
          {stores.map((store) => {
            const isOwner = storeCan(store, "store.manage");
            const busy = busyId === store.storeId;
            const live = storeStatus(store) === "Live";
            const editing = editingId === store.storeId;

            return (
              <li key={store.storeId} className="flex items-center gap-3 px-5 py-3.5">
                <StoreAvatar name={store.storeName} size="h-9 w-9 text-sm" />

                <div className="min-w-0 flex-1">
                  {editing ? (
                    <input
                      autoFocus
                      value={draftName}
                      maxLength={200}
                      aria-label="Store name"
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveRename(store);
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setEditingId(null);
                        }
                      }}
                      className="h-9 w-full rounded-lg border border-ink px-3 text-sm outline-none focus:ring-4 focus:ring-ink/[0.08]"
                    />
                  ) : (
                    <>
                      <p className="truncate text-sm font-semibold text-ink">{store.storeName}</p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            live ? "bg-emerald-50 text-emerald-700" : "bg-violet-100 text-slate-600"
                          }`}
                        >
                          {storeStatus(store)}
                        </span>
                        {store.storeId === activeId && (
                          <span className="text-slate-600">Current store</span>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {isOwner && (
                  <div className="flex shrink-0 items-center gap-1">
                    {editing ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => saveRename(store)}
                          className="rounded-lg bg-orange-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-orange-600/90 transition disabled:opacity-60"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 transition"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => startRename(store)}
                          className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink hover:bg-slate-100 transition disabled:opacity-60"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => remove(store)}
                          className="rounded-lg px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 transition disabled:opacity-60"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {error && (
          <p role="alert" className="mx-5 mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

// Current store name next to the logo; lists every store, switches between them, and creates new ones
function StoreSwitcher({ variant = "bar", collapsed = false }) {
  const rail = variant === "rail";
  const navigate = useNavigate();
  const session = useSession();
  const stores = session?.stores || [];
  const active = getActiveStore(session);
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const menuRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);

  useDismiss(menuRef, open, close);

  // Refresh the list when the menu opens, in case stores changed elsewhere
  useEffect(() => {
    if (!open) return;
    apiGet("/api/v1/stores/").then((res) => {
      if (res.ok && Array.isArray(res.data)) setStores(res.data);
    });
  }, [open]);

  const choose = (storeId) => {
    setOpen(false);
    if (storeId !== session?.storeId) setActiveStore(storeId);
  };

  const itemClass =
    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-ink hover:bg-slate-100 transition";

  return (
    <div ref={menuRef} className="relative min-w-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title={rail ? active?.storeName || "No store yet" : undefined}
        className={
          rail
            ? `flex h-10 w-full min-w-0 items-center gap-2.5 rounded-lg px-1.5 text-white transition duration-150 hover:bg-white/[0.07] ${collapsed ? "justify-center" : ""}`
            : "flex h-10 min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 hover:border-slate-300 hover:bg-slate-100 transition"
        }
      >
        <StoreAvatar
          name={active?.storeName}
          size={rail ? "h-7 w-7 text-xs" : "h-7 w-7 text-xs"}
          className={rail ? "bg-brand-gold-500 text-ink ring-1 ring-brand-gold-400/50" : ""}
        />
        {!collapsed && (
          <span
            className={
              rail
                ? "min-w-0 flex-1 truncate text-left text-[13.5px] font-semibold text-white/95"
                : "hidden max-w-[160px] truncate text-sm font-semibold text-ink sm:inline"
            }
          >
            {active?.storeName || "No store yet"}
          </span>
        )}
        {!rail && (
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute left-0 z-50 w-64 rounded-xl border border-slate-200 bg-white p-1.5 text-ink shadow-lg shadow-ink/10 ${
            rail ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"
          }`}
        >
          <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">
            Your stores
          </p>

          <div className="max-h-64 overflow-y-auto">
            {stores.map((store) => (
              <button
                key={store.storeId}
                type="button"
                role="menuitemradio"
                aria-checked={store.storeId === session?.storeId}
                onClick={() => choose(store.storeId)}
                className={itemClass}
              >
                <StoreAvatar name={store.storeName} />
                <span className="min-w-0 flex-1 truncate font-medium">{store.storeName}</span>
                {store.storeId === session?.storeId && (
                  <Check className="h-4 w-4 shrink-0 text-ink" strokeWidth={2.2} />
                )}
              </button>
            ))}
          </div>

          <div className="my-1 h-px bg-slate-200" />

          {stores.length > 0 && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setShowAll(true);
              }}
              className={itemClass}
            >
              <span className="flex h-7 w-7 items-center justify-center text-slate-500">
                <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />
              </span>
              All stores
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              navigate(`${ONBOARDING_PATH}?new=1`);
            }}
            className={`${itemClass} font-semibold`}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-dashed border-slate-300 text-ink">
              <Plus className="h-4 w-4" strokeWidth={2} />
            </span>
            Create new store
          </button>
        </div>
      )}

      {showAll && (
        <StoresDialog
          stores={stores}
          activeId={session?.storeId}
          onClose={() => setShowAll(false)}
        />
      )}
    </div>
  );
}

// Avatar + name; opens a small menu with Profile, Settings and Logout
function ProfileMenu({ variant = "bar" }) {
  const rail = variant === "rail";
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  const close = useCallback(() => setOpen(false), []);

  useDismiss(menuRef, open, close);

  const logout = () => {
    setOpen(false);
    endSession();
    navigate("/auth/signin", { replace: true });
  };

  const itemClass =
    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-slate-100 transition";

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        aria-label={rail ? "Account" : undefined}
        title={rail ? "Account" : undefined}
        className={
          rail
            ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition duration-150 hover:bg-white/[0.08]"
            : "flex h-11 items-center gap-2.5 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100 transition sm:pr-3"
        }
      >
        <span
          className={`flex items-center justify-center rounded-full text-sm font-semibold ${
            rail
              ? "h-7 w-7 bg-white/95 text-xs text-ink ring-1 ring-brand-gold-500/40"
              : "h-9 w-9 bg-ink text-white"
          }`}
        >
          A
        </span>
        {!rail && (
          <>
            <span className="hidden sm:inline text-sm font-medium text-ink">Admin</span>
            <ChevronDown
              className={`h-4 w-4 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-50 w-48 rounded-xl border border-slate-200 bg-white p-1.5 text-ink shadow-lg shadow-ink/10 ${
            rail ? "bottom-[calc(100%+8px)] left-0" : "right-0 top-[calc(100%+8px)]"
          }`}
        >
          <Link
            role="menuitem"
            to={`/profile?from=${encodeURIComponent(pathname)}`}
            onClick={() => setOpen(false)}
            className={itemClass}
          >
            <User className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
            Profile
          </Link>
          <Link
            role="menuitem"
            to={`${BASE}/settings`}
            onClick={() => setOpen(false)}
            className={itemClass}
          >
            <Settings className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
            Settings
          </Link>
          <div className="my-1 h-px bg-slate-200" />
          <button
            type="button"
            role="menuitem"
            onClick={logout}
            className={`${itemClass} text-red-600 hover:bg-red-50`}
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            Logout
          </button>
        </div>
      )}
    </div>
  );
}

function NotificationsButton({ tone = "rail" }) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  const rail = tone === "rail";

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        aria-label="Notifications"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Notifications"
        onClick={() => setOpen((v) => !v)}
        className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition duration-150 ${
          rail
            ? open
              ? "bg-white/[0.12] text-brand-gold-400"
              : "text-white/75 hover:bg-white/[0.08] hover:text-white"
            : open
              ? "bg-white/15 text-brand-gold-400"
              : "text-white hover:bg-white/10"
        }`}
      >
        <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={`absolute z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 bg-white text-ink shadow-lg shadow-ink/15 ${
            rail ? "bottom-[calc(100%+10px)] left-0" : "right-0 top-[calc(100%+10px)]"
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            <button
              type="button"
              aria-label="Close notifications"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-ink"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <div className="px-4 py-7 text-center">
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-brand-gold-50 text-brand-gold-600">
              <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-medium text-ink">You&apos;re all caught up</p>
            <p className="mt-1 text-xs text-slate-500">No new notifications yet.</p>
          </div>
          <div className="border-t border-slate-200 p-1.5">
            <Link
              to={`${BASE}/settings?section=Notifications`}
              onClick={() => setOpen(false)}
              className="flex w-full items-center justify-center rounded-lg px-3 py-2 text-xs font-medium text-ink transition hover:bg-brand-cream-300"
            >
              Notification settings
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

// Top bar on phones and tablets only (the sidebar carries brand, search and account from md up)
export function AdminHeader() {
  // Back from "View store": return to where the user was on this page
  useEffect(() => {
    restoreAdminScroll();
    const kept = (e) => e.persisted && forgetAdminReturn();
    window.addEventListener("pageshow", kept);
    return () => window.removeEventListener("pageshow", kept);
  }, []);

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-3 bg-ink px-3 text-white lg:hidden">
      <button
        type="button"
        aria-label="Open menu"
        onClick={() => window.dispatchEvent(new Event(ADMIN_NAV_EVENT))}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition hover:bg-white/10"
      >
        <Menu className="h-5 w-5" strokeWidth={1.75} />
      </button>
      <BrandMark to={`${BASE}/home`} />
      <div className="flex-1" />
      <AssistantButton tone="header" />
      <NotificationsButton tone="header" />
    </header>
  );
}
