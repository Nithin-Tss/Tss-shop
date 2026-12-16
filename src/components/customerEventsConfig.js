/**
 * Frontend-only configuration and clearly identified UI preview data
 * for Customer Events integrations and event activity.
 */

export const DEFAULT_CUSTOMER_INTEGRATIONS = [
  {
    id: "ga4",
    name: "Google Analytics 4",
    description:
      "Track storefront pageviews, product views, checkout funnels, and purchase events.",
    fieldLabel: "Measurement ID",
    fieldPlaceholder: "G-XXXXXXXXXX",
    trackingId: "",
    enabled: false,
    configured: false,
    notes: "",
  },
  {
    id: "meta-pixel",
    name: "Meta Pixel",
    description: "Measure Meta ad conversions, build retargeting audiences, and optimize delivery.",
    fieldLabel: "Pixel ID",
    fieldPlaceholder: "123456789012345",
    trackingId: "",
    enabled: false,
    configured: false,
    notes: "",
  },
  {
    id: "gtm",
    name: "Google Tag Manager",
    description: "Manage marketing tags, data layer triggers, and custom client-side containers.",
    fieldLabel: "Container ID",
    fieldPlaceholder: "GTM-XXXXXXX",
    trackingId: "",
    enabled: false,
    configured: false,
    notes: "",
  },
  {
    id: "tiktok-pixel",
    name: "TikTok Pixel",
    description: "Capture TikTok campaign attribution, add-to-cart actions, and completed orders.",
    fieldLabel: "Pixel Code",
    fieldPlaceholder: "CXXXXXXXXXXXXXXXXX",
    trackingId: "",
    enabled: false,
    configured: false,
    notes: "",
  },
  {
    id: "custom-tracking",
    name: "Custom Tracking",
    description: "Configure a custom client-side pixel script or external tracking endpoint.",
    fieldLabel: "Script / Endpoint Identifier",
    fieldPlaceholder: "https://tracking.example.com/pixel.js",
    trackingId: "",
    enabled: false,
    configured: false,
    notes: "",
  },
];

const STORAGE_PREFIX = "tss_customer_events_integrations_v1:";

export function loadStoreIntegrations(storeId) {
  if (!storeId) return DEFAULT_CUSTOMER_INTEGRATIONS.map((item) => ({ ...item }));
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${storeId}`);
    if (!raw) return DEFAULT_CUSTOMER_INTEGRATIONS.map((item) => ({ ...item }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return DEFAULT_CUSTOMER_INTEGRATIONS.map((item) => ({ ...item }));
    }
    return parsed;
  } catch {
    return DEFAULT_CUSTOMER_INTEGRATIONS.map((item) => ({ ...item }));
  }
}

export function saveStoreIntegrations(storeId, integrations) {
  if (!storeId) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${storeId}`, JSON.stringify(integrations));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function isoHoursAgo(hoursAgo) {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
}

function isoDaysAgo(daysAgo) {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

export function buildPreviewCustomerEvents() {
  return [
    {
      id: "evt_9f8a21c4",
      eventName: "purchase",
      customer: {
        name: "Aarav Sharma",
        email: "aarav.sharma@example.com",
        id: "cust_1042",
        type: "Registered",
      },
      timestamp: isoHoursAgo(1),
      source: "Google Analytics 4",
      status: "Delivered",
      isPreview: true,
      properties: {
        order_id: "ORD-10492",
        currency: "INR",
        value: 2499,
        items_count: 2,
        payment_method: "UPI",
      },
    },
    {
      id: "evt_7d3c18b2",
      eventName: "begin_checkout",
      customer: {
        name: "Meera Nair",
        email: "meera.nair@example.com",
        id: "cust_1039",
        type: "Registered",
      },
      timestamp: isoHoursAgo(2),
      source: "Meta Pixel",
      status: "Delivered",
      isPreview: true,
      properties: {
        checkout_token: "chk_8821a",
        currency: "INR",
        value: 1850,
        items_count: 1,
      },
    },
    {
      id: "evt_5b1e90d7",
      eventName: "add_to_cart",
      customer: {
        name: "Guest Visitor",
        email: "—",
        id: "anon_5581f",
        type: "Guest",
      },
      timestamp: isoHoursAgo(3),
      source: "TikTok Pixel",
      status: "Failed",
      isPreview: true,
      properties: {
        product_id: "prod_334",
        product_title: "Linen Summer Shirt",
        quantity: 1,
        error: "Pixel timeout (UI preview sample)",
      },
    },
    {
      id: "evt_4a9d62e1",
      eventName: "page_view",
      customer: {
        name: "Rohan Verma",
        email: "rohan.v@example.com",
        id: "cust_1018",
        type: "Registered",
      },
      timestamp: isoHoursAgo(4),
      source: "Google Tag Manager",
      status: "Delivered",
      isPreview: true,
      properties: {
        page_path: "/collections/new-arrivals",
        referrer: "https://instagram.com",
        device: "Mobile",
      },
    },
    {
      id: "evt_3c2f74a9",
      eventName: "view_item",
      customer: {
        name: "Ananya Iyer",
        email: "ananya.iyer@example.com",
        id: "cust_1004",
        type: "Registered",
      },
      timestamp: isoHoursAgo(5),
      source: "Custom Tracking",
      status: "Pending",
      isPreview: true,
      properties: {
        product_id: "prod_812",
        sku: "TSS-KUR-09",
        price: 1599,
        currency: "INR",
      },
    },
    {
      id: "evt_2e8b45c3",
      eventName: "purchase",
      customer: {
        name: "Vikram Patel",
        email: "vikram.patel@example.com",
        id: "cust_0992",
        type: "Registered",
      },
      timestamp: isoDaysAgo(2),
      source: "Meta Pixel",
      status: "Delivered",
      isPreview: true,
      properties: {
        order_id: "ORD-10461",
        currency: "INR",
        value: 4290,
        items_count: 3,
      },
    },
    {
      id: "evt_1f6a39b8",
      eventName: "sign_up",
      customer: {
        name: "Priya Menon",
        email: "priya.m@example.com",
        id: "cust_0985",
        type: "Registered",
      },
      timestamp: isoDaysAgo(3),
      source: "Google Analytics 4",
      status: "Delivered",
      isPreview: true,
      properties: {
        method: "email",
        marketing_opt_in: true,
      },
    },
    {
      id: "evt_0d5c82a4",
      eventName: "add_to_cart",
      customer: {
        name: "Guest Visitor",
        email: "—",
        id: "anon_4120c",
        type: "Guest",
      },
      timestamp: isoDaysAgo(5),
      source: "Google Tag Manager",
      status: "Failed",
      isPreview: true,
      properties: {
        product_id: "prod_209",
        quantity: 2,
        error: "Container blocked by browser privacy setting (UI preview sample)",
      },
    },
    {
      id: "evt_8c4e17f2",
      eventName: "view_item",
      customer: {
        name: "Kabir Malhotra",
        email: "kabir.m@example.com",
        id: "cust_0951",
        type: "Registered",
      },
      timestamp: isoDaysAgo(6),
      source: "Google Analytics 4",
      status: "Delivered",
      isPreview: true,
      properties: {
        product_id: "prod_510",
        product_title: "Handloom Cotton Kurta",
        price: 2100,
        currency: "INR",
      },
    },
    {
      id: "evt_6a1b93d5",
      eventName: "begin_checkout",
      customer: {
        name: "Sneha Kulkarni",
        email: "sneha.k@example.com",
        id: "cust_0912",
        type: "Registered",
      },
      timestamp: isoDaysAgo(10),
      source: "TikTok Pixel",
      status: "Delivered",
      isPreview: true,
      properties: {
        checkout_token: "chk_7102b",
        currency: "INR",
        value: 3199,
        items_count: 2,
      },
    },
    {
      id: "evt_5e9d24c0",
      eventName: "page_view",
      customer: {
        name: "Guest Visitor",
        email: "—",
        id: "anon_2904a",
        type: "Guest",
      },
      timestamp: isoDaysAgo(15),
      source: "Custom Tracking",
      status: "Delivered",
      isPreview: true,
      properties: {
        page_path: "/",
        device: "Desktop",
      },
    },
    {
      id: "evt_4b7f11e6",
      eventName: "purchase",
      customer: {
        name: "Devika Rao",
        email: "devika.rao@example.com",
        id: "cust_0880",
        type: "Registered",
      },
      timestamp: isoDaysAgo(22),
      source: "Google Analytics 4",
      status: "Delivered",
      isPreview: true,
      properties: {
        order_id: "ORD-10319",
        currency: "INR",
        value: 5499,
        items_count: 4,
      },
    },
  ];
}
