import { lazy, Suspense, useEffect } from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";

import EditingThemeBar from "@/components/EditingThemeBar";
import Home from "@/pages/Home";
const Signin = lazy(() => import("@/pages/Signin"));
const Signup = lazy(() => import("@/pages/Signup"));
const StoreSelect = lazy(() => import("@/pages/StoreSelect"));
const Onboarding = lazy(() => import("@/pages/Onboarding"));
const Account = lazy(() => import("@/pages/Account"));
const OrderHistory = lazy(() => import("@/pages/OrderHistory"));
const EditorDemo = lazy(() => import("@/pages/EditorDemo"));
const AdminOnlineStore = lazy(() => import("@/pages/AdminOnlineStore"));
const ThemeView = lazy(() => import("@/pages/ThemeView"));
const AdminCustomize = lazy(() => import("@/pages/AdminCustomize"));
const AdminSettings = lazy(() => import("@/pages/AdminSettings"));
const AdminHelp = lazy(() => import("@/pages/AdminHelp"));
const AdminHome = lazy(() => import("@/pages/AdminHome"));
const AdminProducts = lazy(() => import("@/pages/AdminProducts"));
const AdminAddProduct = lazy(() => import("@/pages/AdminAddProduct"));
const AdminProductDetails = lazy(() => import("@/pages/AdminProductDetails"));
const AdminCollections = lazy(() => import("@/pages/AdminCollections"));
const AdminAddCollection = lazy(() => import("@/pages/AdminAddCollection"));
const AdminCatalogues = lazy(() => import("@/pages/AdminCatalogues"));
const AdminAddCatalogue = lazy(() => import("@/pages/AdminAddCatalogue"));
const BlogPostsPage = lazy(() =>
  import("@/pages/AdminContent").then((m) => ({ default: m.BlogPostsPage }))
);
const StorePagesPage = lazy(() => import("@/pages/AdminPages"));
const AdminMedia = lazy(() => import("@/pages/AdminMedia"));
const AdminMenus = lazy(() => import("@/pages/AdminMenus"));
const AdminInventory = lazy(() => import("@/pages/AdminInventory"));
const AdminPurchaseOrders = lazy(() => import("@/pages/AdminPurchaseOrders"));
const AdminTransfers = lazy(() => import("@/pages/AdminTransfers"));
const AdminGiftCards = lazy(() => import("@/pages/AdminGiftCards"));
const AdminOrders = lazy(() => import("@/pages/AdminOrders"));
const AdminOrderDetails = lazy(() => import("@/pages/AdminOrderDetails"));
const AdminDrafts = lazy(() => import("@/pages/AdminDrafts"));
const AdminDraftDetails = lazy(() => import("@/pages/AdminDraftDetails"));
const AdminAbandonedCheckouts = lazy(() => import("@/pages/AdminAbandonedCheckouts"));
const AdminCreateOrder = lazy(() => import("@/pages/AdminCreateOrder"));
const AdminCustomers = lazy(() => import("@/pages/AdminCustomers"));
const AdminCustomerDetails = lazy(() => import("@/pages/AdminCustomerDetails"));
const AdminAddCustomer = lazy(() => import("@/pages/AdminAddCustomer"));
const AdminOverview = lazy(() => import("@/pages/AdminOverview"));
const AdminReports = lazy(() => import("@/pages/AdminReports"));
const AdminReportExploration = lazy(() => import("@/pages/AdminReportExploration"));
const AdminReportDetail = lazy(() => import("@/pages/AdminReportDetail"));
const AdminAnalytics = lazy(() => import("@/pages/AdminAnalytics"));
const AdminLiveView = lazy(() => import("@/pages/AdminLiveView"));
const AdminDiscounts = lazy(() => import("@/pages/AdminDiscounts"));
const AdminCreateDiscount = lazy(() => import("@/pages/AdminCreateDiscount"));
const AdminPlatform = lazy(() => import("@/pages/AdminPlatform"));
const AdminApps = lazy(() => import("@/pages/AdminApps"));
const Terms = lazy(() => import("@/pages/Terms"));
const Privacy = lazy(() => import("@/pages/Privacy"));
const Contact = lazy(() => import("@/pages/Contact"));
const Blog = lazy(() => import("@/pages/Blog"));
const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const VerifyEmail = lazy(() => import("@/pages/VerifyEmail"));
import { can, useSession } from "@/lib/auth";
import { clearApps, clearFlags, loadApps, loadFlags, useFlags } from "@/lib/featureFlags";

export default function App() {
  // Switching store remounts every page, so each one re-fetches the new store's data
  const session = useSession();
  const storeId = session?.storeId || "none";
  const signedIn = Boolean(session?.token);
  const flagsOn = useFlags();

  // Flags (and the installed apps they back) are per store: fetch again when the store changes,
  // drop them on sign-out
  useEffect(() => {
    if (signedIn && storeId !== "none") {
      loadFlags();
      loadApps();
    } else {
      clearFlags();
      clearApps();
    }
  }, [signedIn, storeId]);

  return (
    <Suspense fallback={<div className="p-8 text-sm text-neutral-500">Loading...</div>}>
      <Routes key={storeId}>
        <Route path="/" element={<Home />} />
        <Route path="/auth/signin" element={<Signin />} />
        <Route path="/auth/signup" element={<Signup />} />
        <Route path="/auth/stores" element={<StoreSelect />} />
        <Route path="/auth/onboarding" element={<Onboarding />} />
        {/* Admin pages and the profile need a signed-in user; otherwise go to sign-in first */}
        <Route element={<RequireSignIn />}>
          <Route path="/profile" element={<Account />} />
          <Route path="/account" element={<Account />} />
          <Route path="/account/orders" element={<OrderHistory />} />
          <Route path="/orders" element={<OrderHistory />} />
          <Route path="/admin" element={<Navigate to="/admin/online-store/home" replace />} />
          <Route path="/admin/settings" element={<AdminSettings />} />
          <Route path="/admin/apps" element={<AdminApps />} />
          <Route path="/admin/help" element={<AdminHelp />} />
          <Route path="/admin/help/articles/:articleSlug" element={<AdminHelp />} />
          <Route path="/admin/help/tickets" element={<AdminHelp view="tickets" />} />
          <Route path="/admin/help/tickets/:ticketId" element={<AdminHelp view="tickets" />} />
          <Route path="/admin/help/:topic" element={<AdminHelp />} />
          <Route path="/admin/online-store/home" element={<AdminHome />} />
          <Route path="/admin/online-store/settings" element={<AdminSettings />} />
          <Route
            path="/admin/online-store/content"
            element={<Navigate to="/admin/online-store/content/menus" replace />}
          />
          <Route path="/admin/online-store/content/menus" element={<AdminMenus />} />
          <Route
            path="/admin/online-store/menus"
            element={<Navigate to="/admin/online-store/content/menus" replace />}
          />
          <Route
            path="/admin/content/menus"
            element={<Navigate to="/admin/online-store/content/menus" replace />}
          />
          {/* Pages a role may not have (see can() in lib/auth.js); the API refuses them anyway */}
          <Route element={<RequirePermission permission="themes.view" />}>
            <Route path="/admin/online-store" element={<AdminOnlineStore />} />
            <Route path="/admin/online-store/view/:themeId" element={<ThemeView />} />
          </Route>
          <Route element={<RequirePermission permission="themes.manage" />}>
            <Route
              path="/admin/online-store/customize"
              element={
                <>
                  <AdminCustomize />
                  <EditingThemeBar />
                </>
              }
            />
            <Route path="/admin/online-store/pages" element={<StorePagesPage />} />
            <Route path="/admin/online-store/media" element={<AdminMedia />} />
            <Route path="/admin/online-store/blog-posts" element={<BlogPostsPage />} />
            {/* Theme code editor: it saves theme files */}
            <Route path="/editor-demo" element={<EditorDemoRedirect />} />
            <Route
              path="/admin/online-store/code"
              element={
                <>
                  <EditorDemo />
                  <EditingThemeBar />
                </>
              }
            />
          </Route>
          <Route element={<RequirePermission permission="products.view" />}>
            <Route path="/admin/online-store/products" element={<AdminProducts />} />
            <Route path="/admin/online-store/purchase-orders" element={<AdminPurchaseOrders />} />
            <Route
              path="/admin/online-store/products/purchase-orders"
              element={<AdminPurchaseOrders />}
            />
            <Route path="/admin/online-store/transfers" element={<AdminTransfers />} />
            <Route path="/admin/online-store/products/transfers" element={<AdminTransfers />} />
            <Route path="/admin/online-store/gift-cards" element={<AdminGiftCards />} />
            <Route path="/admin/online-store/products/gift-cards" element={<AdminGiftCards />} />
            <Route
              path="/admin/online-store/products/:productId"
              element={<AdminProductDetails />}
            />
            <Route path="/admin/online-store/collections" element={<AdminCollections />} />
            <Route path="/admin/online-store/catalogues" element={<AdminCatalogues />} />
          </Route>
          <Route element={<RequirePermission permission="products.manage" />}>
            <Route path="/admin/online-store/products/new" element={<AdminAddProduct />} />
            <Route path="/admin/online-store/collections/new" element={<AdminAddCollection />} />
            <Route
              path="/admin/online-store/collections/:collectionId"
              element={<AdminAddCollection />}
            />
            <Route path="/admin/online-store/catalogues/new" element={<AdminAddCatalogue />} />
            <Route path="/admin/online-store/catalogs/new" element={<AdminAddCatalogue />} />
            <Route
              path="/admin/online-store/catalogues/:catalogueId"
              element={<AdminAddCatalogue />}
            />
          </Route>
          <Route element={<RequirePermission permission="inventory.view" />}>
            <Route path="/admin/online-store/inventory" element={<AdminInventory />} />
            <Route path="/admin/online-store/products/inventory" element={<AdminInventory />} />
          </Route>
          <Route element={<RequirePermission permission="orders.view" />}>
            <Route path="/admin/online-store/orders" element={<AdminOrders />} />
            <Route path="/admin/online-store/orders/:id" element={<AdminOrderDetails />} />
            <Route
              path="/admin/online-store/orders/abandoned-checkouts"
              element={<AdminAbandonedCheckouts />}
            />
          </Route>
          <Route element={<RequirePermission permission="draft_orders.view" />}>
            <Route path="/admin/online-store/orders/drafts" element={<AdminDrafts />} />
            <Route path="/admin/online-store/orders/drafts/:id" element={<AdminDraftDetails />} />
          </Route>
          <Route element={<RequirePermission permission="reports.view" />}>
            <Route path="/admin/online-store/overview" element={<AdminOverview />} />
            <Route path="/admin/online-store/reports" element={<AdminReports />} />
            <Route path="/admin/online-store/reports/new" element={<AdminReportExploration />} />
            <Route path="/admin/online-store/reports/:reportId" element={<AdminReportDetail />} />
            <Route path="/admin/online-store/analytics/new" element={<AdminReportExploration />} />
            <Route path="/admin/online-store/analytics" element={<AdminAnalytics />} />
            <Route path="/admin/online-store/analytics/live" element={<AdminLiveView />} />
          </Route>
          <Route element={<RequirePermission permission="orders.manage" />}>
            <Route path="/admin/online-store/orders/create" element={<AdminCreateOrder />} />
          </Route>
          <Route element={<RequirePermission permission="customers.view" />}>
            <Route path="/admin/online-store/customers" element={<AdminCustomers />} />
            <Route path="/admin/online-store/customers/:id" element={<AdminCustomerDetails />} />
          </Route>
          <Route element={<RequirePermission permission="customers.manage" />}>
            <Route path="/admin/online-store/customers/new" element={<AdminAddCustomer />} />
          </Route>
          <Route element={<RequirePermission permission="discounts.view" />}>
            <Route path="/admin/online-store/discounts" element={<AdminDiscounts />} />
            <Route path="/admin/online-store/discounts/new" element={<AdminCreateDiscount />} />
            <Route
              path="/admin/online-store/discounts/new/:discountType"
              element={<AdminCreateDiscount />}
            />
            <Route
              path="/admin/online-store/discounts/:discountId/edit"
              element={<AdminCreateDiscount />}
            />
            <Route
              path="/admin/online-store/discounts/amount-off-products"
              element={<AdminCreateDiscount initialType="amount-off-products" />}
            />
            <Route
              path="/admin/online-store/discounts/buy-x-get-y"
              element={<AdminCreateDiscount initialType="buy-x-get-y" />}
            />
            <Route
              path="/admin/online-store/discounts/amount-off-order"
              element={<AdminCreateDiscount initialType="amount-off-order" />}
            />
            <Route
              path="/admin/online-store/discounts/free-shipping"
              element={<AdminCreateDiscount initialType="free-shipping" />}
            />
          </Route>
          {/* Platform administration: the API refuses anyone who isn't a platform administrator */}
          <Route path="/admin/platform" element={<AdminPlatform />} />
          {/* Support staff work tickets in the separate Tss-helpdesk app; merchants see theirs in Help > My support tickets */}
          <Route
            path="/admin/support-tickets"
            element={<Navigate to="/admin/help/tickets" replace />}
          />
          <Route
            path="/admin/support-tickets/:ticketId"
            element={<Navigate to="/admin/help/tickets" replace />}
          />
          <Route path="/admin/platform/support" element={<Navigate to="/admin/help" replace />} />
          <Route element={<RequirePermission permission="shipping.view" />}>
            <Route
              path="/admin/online-store/shipping"
              element={<Navigate to="/admin/settings" replace />}
            />
            <Route
              path="/admin/online-store/tax"
              element={<Navigate to="/admin/settings" replace />}
            />
          </Route>
          <Route element={<RequirePermission permission="webhooks.manage" />}>
            <Route
              path="/admin/online-store/webhooks"
              element={<Navigate to="/admin/settings?section=Webhooks" replace />}
            />
          </Route>
          <Route element={<RequirePermission permission="audit.view" />}>
            <Route
              path="/admin/online-store/audit-log"
              element={<Navigate to="/admin/settings?section=Audit%20log" replace />}
            />
          </Route>
        </Route>
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/contact" element={<Contact />} />
        {flagsOn("blog") && <Route path="/blog" element={<Blog />} />}
        {flagsOn("blog") && <Route path="/blog/:slug" element={<Blog />} />}
        <Route path="/auth/forgot-password" element={<ForgotPassword />} />
        {/* Links sent by email (see the backend's apps/identity/email_links.py) */}
        <Route path="/auth/reset-password" element={<ResetPassword />} />
        <Route path="/auth/verify-email" element={<VerifyEmail />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

// Signed out (never signed in, signed out, or the session expired): go to
// sign-in instead of showing a page whose API calls would all fail with 401.
// Sign-in brings the user back here afterwards (?next=).
function RequireSignIn() {
  const session = useSession();
  const location = useLocation();

  if (!session?.token) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/auth/signin?next=${next}`} replace />;
  }

  return <Outlet />;
}

// /editor-demo is the old address of the code editor: keep it working, carrying its query string
// along (?theme=<draftId>, ?file=...), so "Edit code" on a draft still opens that draft.
function EditorDemoRedirect() {
  const location = useLocation();
  return <Navigate to={`/admin/online-store/code${location.search}`} replace />;
}

// The user's role in the current store doesn't allow this page: say so instead
// of showing a page whose every request would fail with 403.
function RequirePermission({ permission }) {
  const session = useSession();

  if (!can(session, permission)) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-4 text-center">
        <h1 className="text-3xl font-bold text-slate-900">No access</h1>
        <p className="text-sm text-slate-500">
          Your role in this store doesn't include this page. Ask the store owner if you need it.
        </p>
        <Link to="/admin/online-store/home" className="font-medium text-violet-600 hover:underline">
          Back to admin home
        </Link>
      </main>
    );
  }

  return <Outlet />;
}

// Without a catch-all, an unknown URL renders nothing: a blank page
function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-4 text-center">
      <h1 className="text-3xl font-bold text-slate-900">Page not found</h1>
      <p className="text-sm text-slate-500">This page doesn't exist yet.</p>
      <Link to="/" className="font-medium text-violet-600 hover:underline">
        Back to home
      </Link>
    </main>
  );
}
