import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AdminSidebar, { AdminHeader, NavIcon } from "@/components/AdminSidebar";
import { apiGet, apiPost } from "@/lib/api";
import { formatAmount } from "@/lib/formatPrice";
import { useCan } from "@/lib/auth";
import Icon from "@/components/Icons";

// apiPost returns { formError, fieldErrors } on failure, never `.error` — read the
// real server message from there instead of falling straight to a generic fallback string.
function apiErrorMessage(res, fallback) {
  return res.formError || Object.values(res.fieldErrors || {})[0] || fallback;
}

function renderDraftStatusBadge(status) {
  const s = (status || "open").toLowerCase();

  if (s === "completed" || s === "closed") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-ink">
        <span className="w-1.5 h-1.5 rounded-full bg-ink" />
        Completed
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">
      <span className="w-1.5 h-1.5 rounded-full bg-orange-600" />
      Open
    </span>
  );
}

export default function AdminDraftDetails() {
  const { id: draftId } = useParams();
  const navigate = useNavigate();
  const canCreateOrder = useCan("orders.manage");

  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [markPaid, setMarkPaid] = useState(false);
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState("");
  const [createdOrder, setCreatedOrder] = useState(null);

  useEffect(() => {
    async function fetchDraft() {
      setLoading(true);
      const res = await apiGet(`/api/v1/orders/drafts/${draftId}/`);
      if (res.ok && res.data) {
        setDraft(res.data);
        setLoadError("");
      } else {
        setLoadError(res.error || "Draft order not found or access restricted.");
      }
      setLoading(false);
    }
    fetchDraft();
  }, [draftId]);

  const isOpen = (draft?.status || "open").toLowerCase() === "open";
  const curr = draft?.currency_code || "AUD";

  const handleCreateOrder = async () => {
    setCreating(true);
    setActionError("");

    const res = await apiPost(`/api/v1/orders/drafts/${draftId}/complete/`);
    if (!res.ok) {
      setCreating(false);
      setActionError(apiErrorMessage(res, "Failed to create order from this draft."));
      return;
    }

    const order = res.data;
    setCreatedOrder(order);
    setDraft((prev) => (prev ? { ...prev, status: "completed", order: order.id } : prev));

    if (markPaid) {
      const payRes = await apiPost("/api/v1/payments/", {
        order: order.id,
        amount: order.total,
        provider: "manual",
      });
      setCreating(false);

      if (!payRes.ok) {
        setActionError(
          `Order ${order.order_number} was created, but marking it as paid failed: ` +
            apiErrorMessage(payRes, "Could not record the payment.")
        );
        return;
      }
    } else {
      setCreating(false);
    }

    navigate("/admin/online-store/orders");
  };

  if (loading) {
    return (
      <div
        className="min-h-screen overflow-x-clip bg-slate-100 text-ink"
        style={{ overflowX: "clip" }}
      >
        <AdminHeader />
        <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
          <AdminSidebar />
          <main className="min-w-0 flex-1 px-4 sm:px-8 py-6 max-w-5xl mx-auto w-full admin-help-pad">
            <div className="animate-pulse space-y-4">
              <div className="h-6 w-48 bg-slate-200 rounded" />
              <div className="h-40 bg-white border border-slate-200 rounded-2xl" />
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (loadError || !draft) {
    return (
      <div
        className="min-h-screen overflow-x-clip bg-slate-100 text-ink"
        style={{ overflowX: "clip" }}
      >
        <AdminHeader />
        <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
          <AdminSidebar />
          <main className="min-w-0 flex-1 px-4 sm:px-8 py-6 max-w-5xl mx-auto w-full admin-help-pad">
            <Link
              to="/admin/online-store/orders/drafts"
              className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-orange-600 mb-4"
            >
              <NavIcon name="orders" className="h-4 w-4" />
              <span>Back to drafts</span>
            </Link>
            <div className="p-6 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {loadError || "Draft order not found."}
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen overflow-x-clip bg-slate-100 text-ink"
      style={{ overflowX: "clip" }}
    >
      <AdminHeader />

      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        <AdminSidebar />

        <main className="min-w-0 flex-1 px-4 sm:px-8 py-6 max-w-5xl mx-auto w-full admin-help-pad">
          {/* Breadcrumb / Title bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-2 text-slate-700">
              <Link
                to="/admin/online-store/orders/drafts"
                className="hover:text-orange-600 transition-colors flex items-center gap-1 text-slate-500 hover:underline"
              >
                <NavIcon name="orders" className="h-4 w-4" />
                <Icon name="chevron-right" className="h-3.5 w-3.5" />
              </Link>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {draft.draft_number || `#D${draft.id?.slice(0, 4)}`}
              </h1>
              {renderDraftStatusBadge(draft.status)}
            </div>

            {isOpen && canCreateOrder && (
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markPaid}
                    onChange={(e) => setMarkPaid(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-orange-600 cursor-pointer"
                  />
                  Mark as paid
                </label>
                <button
                  type="button"
                  onClick={handleCreateOrder}
                  disabled={creating}
                  className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-600/90 disabled:opacity-50 text-white text-sm font-semibold transition-all shadow-xs"
                >
                  {creating ? "Creating..." : "Create order"}
                </button>
              </div>
            )}
          </div>

          {actionError && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between gap-3">
              <span>{actionError}</span>
              <div className="flex items-center gap-3 shrink-0">
                {createdOrder && (
                  <Link
                    to={`/admin/online-store/orders/${createdOrder.id}`}
                    className="font-semibold hover:underline whitespace-nowrap"
                  >
                    View order
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setActionError("")}
                  className="text-red-400 hover:text-red-700 font-bold"
                >
                  <Icon name="x" className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* 2-COLUMN GRID */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT: Line items */}
            <div className="lg:col-span-8 space-y-5">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs">
                <h2 className="text-base font-bold text-slate-900 mb-4">Products</h2>

                {draft.details && draft.details.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {draft.details.map((it) => (
                      <div
                        key={it.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{it.title}</p>
                        </div>

                        <div className="flex items-center gap-4">
                          <span className="text-xs text-slate-500">
                            {formatAmount(it.unit_price, curr)} each
                          </span>
                          <span className="text-xs text-slate-500">Qty: {it.quantity}</span>
                          <span className="w-20 text-right font-medium text-slate-900">
                            {formatAmount(it.total, curr)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    This draft has no line items.
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT: Summary */}
            <div className="lg:col-span-4 space-y-5">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Customer</h2>
                <p className="text-sm text-slate-800">{draft.customer_name || "—"}</p>
                {draft.po_number && (
                  <p className="text-xs text-slate-500">PO number: {draft.po_number}</p>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-2.5 text-sm text-slate-700">
                <h2 className="text-sm font-bold text-slate-900 mb-2">Totals</h2>
                {Number(draft.tax_amount || 0) > 0 && (
                  <div className="flex items-center justify-between text-slate-500">
                    <span>Tax</span>
                    <span>{formatAmount(draft.tax_amount, curr)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 font-bold text-base text-slate-900">
                  <span>Total</span>
                  <span>{formatAmount(draft.total, curr)}</span>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
