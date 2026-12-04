import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AdminSidebar, { AdminHeader, PageIcon } from "@/components/AdminSidebar";
import SalesChart from "@/components/SalesChart";
import { DateRangeButton, PRESETS, rangeLabel, smallLabel, todayIn } from "@/components/reportKit";
import { formatMoney, useOverview } from "@/lib/reportsApi";

const OVERVIEW_PRESETS = PRESETS.filter((p) => ["today", "7d", "30d"].includes(p.key));
const MAX_OVERVIEW_DAYS = 400;

export default function OverviewPage() {
  const [preset, setPreset] = useState("30d");
  const [custom, setCustom] = useState(null);
  const [timeZone, setTimeZone] = useState(undefined);

  const today = useMemo(() => todayIn(timeZone), [timeZone]);
  const [from, to] = useMemo(() => {
    if (preset === "custom" && custom) return custom;
    return (OVERVIEW_PRESETS.find((p) => p.key === preset) || OVERVIEW_PRESETS[2]).range(today);
  }, [preset, custom, today]);

  const { data, loading, error, timezone: storeTimezone } = useOverview({ from, to });
  if (storeTimezone && storeTimezone !== timeZone) {
    setTimeZone(storeTimezone);
  }

  const totals = data?.totals;
  const currency = data?.currency_code;
  const show = (value) => (loading || !totals ? "—" : value);
  const presetLabel =
    preset === "custom"
      ? rangeLabel(from, to)
      : (OVERVIEW_PRESETS.find((p) => p.key === preset) || OVERVIEW_PRESETS[2]).label;

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-100" style={{ overflowX: "clip" }}>
      <AdminHeader />

      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        <AdminSidebar />

        <main className="min-w-0 max-w-full flex-1 admin-help-pad">
          {/* Header */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-5 sm:px-6">
            <div>
              <h1 className="flex items-center gap-2.5 text-xl font-semibold text-ink">
                <PageIcon name="overview" />
                Overview
              </h1>

              <p className="mt-1 text-sm text-slate-500">Store overview and performance summary</p>
            </div>

            <Link
              to="/admin/online-store/reports"
              className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white"
            >
              View reports
            </Link>
          </header>

          {/* Content */}
          <div className="p-5">
            <div className="mb-4 flex flex-wrap items-center gap-2.5">
              <DateRangeButton
                label={presetLabel}
                preset={preset}
                range={[from, to]}
                today={today}
                presets={OVERVIEW_PRESETS}
                maxDays={MAX_OVERVIEW_DAYS}
                onPreset={setPreset}
                onCustom={(a, b) => {
                  setCustom([a, b]);
                  setPreset("custom");
                }}
              />
              {preset !== "custom" && <span className={smallLabel}>{rangeLabel(from, to)}</span>}
            </div>

            {error && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}

            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              <OverviewCard
                title="Total sales"
                subtitle={presetLabel}
                value={show(formatMoney(totals?.sales, currency))}
              />
              <OverviewCard title="Orders" subtitle={presetLabel} value={show(totals?.orders)} />
              <OverviewCard
                title="Average order value"
                subtitle={presetLabel}
                value={show(formatMoney(totals?.average_order_value, currency))}
              />
              <OverviewCard title="Customers" value={show(totals?.customers)} />
              <OverviewCard title="Products" value={show(totals?.products)} />
            </div>

            {/* Main Sections */}
            <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
              {/* Sales Overview */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-ink">Sales overview</h2>

                <div className="mt-5 flex h-72 items-center justify-center rounded-xl bg-slate-50">
                  {data?.series?.length ? (
                    <SalesChart series={data.series} currency={currency} />
                  ) : (
                    <p className="text-sm text-slate-500">
                      {loading ? "Loading…" : "No sales data available"}
                    </p>
                  )}
                </div>
              </section>

              {/* Recent Activity */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-ink">Recent activity</h2>

                {data?.activity?.length ? (
                  <ul className="mt-5 h-72 divide-y divide-slate-100 overflow-y-auto">
                    {data.activity.map((item, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between gap-3 py-2.5 text-sm"
                      >
                        <span className="min-w-0 truncate text-ink">{item.title}</span>
                        <span className="shrink-0 text-slate-500">
                          {item.amount != null &&
                            `${formatMoney(item.amount, item.currency_code)} · `}
                          {new Date(item.at).toLocaleDateString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-5 flex h-72 items-center justify-center rounded-xl bg-slate-50">
                    <p className="text-sm text-slate-500">
                      {loading ? "Loading…" : "No activity available"}
                    </p>
                  </div>
                )}
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function OverviewCard({ title, subtitle, value = "—" }) {
  return (
    <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <p className="text-sm font-medium text-slate-600">{title}</p>
        {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
      </div>

      <div>
        <p className="mt-3 text-2xl font-bold text-ink">{value}</p>

        <div className="mt-5 h-[2px] bg-sky-400" />
      </div>
    </section>
  );
}
