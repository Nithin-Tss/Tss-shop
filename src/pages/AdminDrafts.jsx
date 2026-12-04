import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AdminSidebar, { AdminHeader, NavIcon, PageIcon } from "@/components/AdminSidebar";
import ExportDraftOrdersModal from "@/components/ExportDraftOrdersModal";
import { apiGet } from "@/lib/api";
import { formatAmount } from "@/lib/formatPrice";
import { useCan } from "@/lib/auth";
import Icon from "@/components/Icons";

function formatDraftDate(dateString) {
  if (!dateString) return "—";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;

  const monthName = date.toLocaleDateString("en-US", { month: "short" });
  const dayNum = date.getDate();
  const timeStr = date
    .toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toLowerCase();

  return `${monthName} ${dayNum} at ${timeStr}`;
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

export default function AdminDrafts() {
  const navigate = useNavigate();
  // The create page needs orders.manage; a draft also needs draft_orders.manage
  const canCreateOrder = useCan("orders.manage");
  const canCreateDraft = useCan("draft_orders.manage") && canCreateOrder;
  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Export modal state
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  useEffect(() => {
    async function fetchDrafts() {
      setLoading(true);
      const res = await apiGet("/api/v1/orders/drafts/?status=open");
      if (res.ok && Array.isArray(res.data)) {
        setDrafts(res.data);
      } else if (res.ok && Array.isArray(res.data?.results)) {
        setDrafts(res.data.results);
      } else {
        setDrafts([]);
      }
      setLoading(false);
    }
    fetchDrafts();
  }, []);

  const filteredDrafts = drafts.filter((d) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const num = (d.draft_number || "").toLowerCase();
    const po = (d.po_number || "").toLowerCase();
    const customer = (d.customer_name || "").toLowerCase();
    const status = (d.status || "").toLowerCase();

    return num.includes(q) || po.includes(q) || customer.includes(q) || status.includes(q);
  });

  // Reset pagination on search
  const [pagedQuery, setPagedQuery] = useState(searchQuery);
  if (pagedQuery !== searchQuery) {
    setPagedQuery(searchQuery);
    setCurrentPage(1);
  }

  const totalPages = Math.ceil(filteredDrafts.length / pageSize) || 1;
  const paginatedDrafts = filteredDrafts.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const allSelected =
    paginatedDrafts.length > 0 && paginatedDrafts.every((d) => selectedIds.has(d.id));

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        paginatedDrafts.forEach((d) => next.add(d.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        paginatedDrafts.forEach((d) => next.delete(d.id));
        return next;
      });
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div
      className="min-h-screen overflow-x-clip bg-slate-100 text-ink"
      style={{ overflowX: "clip" }}
    >
      <AdminHeader />

      {/* 2. BODY LAYOUT */}
      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        {/* SIDEBAR */}
        <AdminSidebar />

        {/* MAIN DRAFTS CONTENT */}
        <main className="min-w-0 flex-1 px-4 sm:px-8 py-6 max-w-full admin-help-pad">
          {/* TITLE & ACTION BAR */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <h1 className="flex items-center gap-2.5 text-[22px] font-bold text-ink">
              <PageIcon name="orders" />
              Drafts
            </h1>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsExportModalOpen(true)}
                className="flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-4 py-2 text-sm font-medium text-ink hover:bg-slate-100 transition cursor-pointer"
              >
                Export
              </button>

              {canCreateDraft && (
                <Link
                  to="/admin/online-store/orders/create?mode=draft"
                  className="flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600/90 transition"
                >
                  Create draft order
                </Link>
              )}
            </div>
          </div>

          {/* DRAFTS TABLE CARD */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {/* TABS & SEARCH BAR */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="flex items-center gap-1.5 rounded-lg bg-violet-100 px-3.5 py-1.5 text-sm font-medium text-ink"
                >
                  <span>All</span>
                  <Icon name="chevrons-up-down" className="h-3.5 w-3.5 text-slate-500" />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 w-full sm:w-64 md:w-80 h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <Icon name="search" className="h-4 w-4 shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search and filter"
                    className="w-full bg-transparent outline-none text-xs sm:text-sm text-ink placeholder:text-slate-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      <Icon name="x" className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  title="Table columns"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition shrink-0"
                >
                  <Icon name="columns" className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* RESPONSIVE TABLE */}
            {!loading && paginatedDrafts.length === 0 ? (
              <div className="flex flex-col items-center justify-center space-y-2 px-4 py-16 text-center text-slate-500">
                <NavIcon name="orders" className="h-8 w-8 text-slate-300" />
                <p className="text-sm font-medium text-slate-700">No draft orders found</p>
                <p className="text-xs text-slate-400 max-w-sm">
                  {searchQuery
                    ? `No draft orders matching "${searchQuery}".`
                    : "Draft orders created manually or as quotes will appear here."}
                </p>
                {canCreateDraft && (
                  <Link
                    to="/admin/online-store/orders/create?mode=draft"
                    className="mt-3 px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-600/90 transition"
                  >
                    Create draft order
                  </Link>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm text-ink">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap select-none">
                      <th className="py-3.5 pl-5 pr-3 w-10">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={handleSelectAll}
                          className="h-4 w-4 rounded border-slate-300 accent-orange-600 cursor-pointer"
                        />
                      </th>
                      <th className="py-3.5 px-3">
                        <span className="inline-flex items-center gap-1 cursor-pointer">
                          Draft order <Icon name="arrow-up" className="h-3 w-3" />
                        </span>
                      </th>
                      <th className="py-3.5 px-3">PO number</th>
                      <th className="py-3.5 px-3">
                        <span className="inline-flex items-center gap-1 cursor-pointer">
                          Date <Icon name="arrow-down" className="h-3 w-3" />
                        </span>
                      </th>
                      <th className="py-3.5 px-3">Customer</th>
                      <th className="py-3.5 px-3 text-center">Status</th>
                      <th className="py-3.5 pl-3 pr-6 text-right">Total</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200">
                    {loading
                      ? // SKELETON
                        [...Array(4)].map((_, i) => (
                          <tr key={i} className="animate-pulse">
                            <td className="py-4 pl-5 pr-3">
                              <div className="h-4 w-4 bg-slate-200 rounded" />
                            </td>
                            <td className="py-4 px-3">
                              <div className="h-4 w-16 bg-slate-200 rounded" />
                            </td>
                            <td className="py-4 px-3">
                              <div className="h-4 w-12 bg-slate-100 rounded" />
                            </td>
                            <td className="py-4 px-3">
                              <div className="h-4 w-28 bg-slate-200 rounded" />
                            </td>
                            <td className="py-4 px-3">
                              <div className="h-4 w-36 bg-slate-200 rounded" />
                            </td>
                            <td className="py-4 px-3 text-center">
                              <div className="h-5 w-20 bg-slate-200 rounded-full mx-auto" />
                            </td>
                            <td className="py-4 pl-3 pr-6 text-right">
                              <div className="h-4 w-16 bg-slate-200 rounded ml-auto" />
                            </td>
                          </tr>
                        ))
                      : paginatedDrafts.map((d) => {
                          const isSelected = selectedIds.has(d.id);
                          const curr = d.currency_code || "AUD";

                          return (
                            <tr
                              key={d.id}
                              onClick={() => navigate(`/admin/online-store/orders/drafts/${d.id}`)}
                              className={`transition-colors whitespace-nowrap hover:bg-slate-50 cursor-pointer ${
                                isSelected ? "bg-slate-100" : ""
                              }`}
                            >
                              {/* Checkbox */}
                              <td className="py-3.5 pl-5 pr-3" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleToggleSelect(d.id)}
                                  className="h-4 w-4 rounded border-slate-300 accent-orange-600 cursor-pointer"
                                />
                              </td>

                              {/* Draft number */}
                              <td className="py-3.5 px-3 font-semibold text-ink">
                                <Link
                                  to={`/admin/online-store/orders/drafts/${d.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="hover:underline"
                                >
                                  {d.draft_number || `#D${d.id?.slice(0, 4)}`}
                                </Link>
                              </td>

                              {/* PO number */}
                              <td className="py-3.5 px-3 text-slate-500 text-xs">
                                {d.po_number || "—"}
                              </td>

                              {/* Date */}
                              <td className="py-3.5 px-3 text-slate-600 text-xs sm:text-sm">
                                {formatDraftDate(d.created_at)}
                              </td>

                              {/* Customer */}
                              <td className="py-3.5 px-3 text-slate-800 font-medium">
                                {d.customer_name || "—"}
                              </td>

                              {/* Status */}
                              <td className="py-3.5 px-3 text-center">
                                {renderDraftStatusBadge(d.status)}
                              </td>

                              {/* Total */}
                              <td className="py-3.5 pl-3 pr-6 text-right font-medium text-ink">
                                {formatAmount(d.total || 0, curr)}
                              </td>
                            </tr>
                          );
                        })}
                  </tbody>
                </table>
              </div>
            )}

            {/* TABLE PAGINATION FOOTER */}
            {filteredDrafts.length > 0 && (
              <div className="flex items-center justify-between gap-4 border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                    aria-label="Previous page"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
                  >
                    <Icon name="chevron-left" className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                    aria-label="Next page"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
                  >
                    <Icon name="chevron-right" className="h-4 w-4" />
                  </button>
                  <span className="min-w-[48px] text-center tabular-nums text-slate-700">
                    {`${(currentPage - 1) * pageSize + 1}-${Math.min(
                      currentPage * pageSize,
                      filteredDrafts.length
                    )}`}
                  </span>
                </div>
                <span className="tabular-nums">Total {filteredDrafts.length} draft orders</span>
              </div>
            )}
          </section>

          {/* LEARN MORE FOOTER */}
          <p className="mt-8 text-center text-sm font-medium text-ink">
            <a href="#" className="hover:underline text-slate-700 hover:text-orange-600">
              Learn more about creating draft orders
            </a>
          </p>
        </main>
      </div>

      {/* EXPORT DRAFT ORDERS MODAL */}
      <ExportDraftOrdersModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        drafts={drafts}
        paginatedDrafts={paginatedDrafts}
        filteredDrafts={filteredDrafts}
        selectedIds={selectedIds}
        searchQuery={searchQuery}
      />
    </div>
  );
}
