import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  RotateCw,
  MoreHorizontal,
  MessageSquare,
  SlidersHorizontal,
  Calendar,
  ChevronDown,
  Bot,
  BarChart2,
  LayoutGrid,
} from "lucide-react";
import AdminSidebar, { AdminHeader } from "@/components/AdminSidebar";
import Icon from "@/components/Icons";
import {
  EmptyState,
  LineChart,
  addDays,
  bucketLabel,
  cardHeading,
  percent,
  rangeLabel,
  shortDate,
  smallLabel,
  todayIn,
  whole,
} from "@/components/reportKit";
import { apiGet } from "@/lib/api";
import { formatMoney, reportQuery } from "@/lib/reportsApi";

const METRIC_META = {
  "Gross sales": {
    key: "gross_sales",
    label: "Gross sales",
    type: "money",
    report: "total-sales-over-time",
  },
  "Net sales": {
    key: "net_sales",
    label: "Net sales",
    type: "money",
    report: "total-sales-over-time",
  },
  "Total orders": {
    key: "orders",
    label: "Total orders",
    type: "number",
    report: "total-sales-over-time",
  },
  "Average order value (AOV)": {
    key: "average_order_value",
    label: "Average order value (AOV)",
    type: "money",
    report: "average-order-value-over-time",
  },
  Sessions: {
    key: "sessions",
    label: "Sessions",
    type: "number",
    report: "conversion-rate-over-time",
  },
  "Conversion rate": {
    key: "conversion_rate",
    label: "Conversion rate",
    type: "percent",
    report: "conversion-rate-over-time",
  },
  "Returning customer rate": {
    key: "returning_rate",
    label: "Returning customer rate",
    type: "percent",
    report: "new-vs-returning-customers-over-time",
  },
};

const DIMENSION_META = {
  "Date / Day": {
    key: "date",
    label: "Date / Day",
    type: "date",
    report: "total-sales-over-time",
    defaultMetrics: ["Gross sales"],
  },
  "Sales channel": {
    key: "channel",
    label: "Sales channel",
    type: "text",
    report: "total-sales-by-sales-channel",
    defaultMetrics: ["Gross sales", "Total orders"],
  },
  "Product title": {
    key: "product",
    label: "Product title",
    type: "text",
    report: "total-sales-by-product",
    defaultMetrics: ["Gross sales", "Net sales"],
  },
  "Referrer source": {
    key: "referrer",
    label: "Referrer source",
    type: "text",
    report: "sessions-by-referrer",
    defaultMetrics: ["Sessions", "Conversion rate"],
  },
  "Customer type": {
    key: "customer_type",
    label: "Customer type",
    type: "text",
    report: "first-time-vs-returning-customer-sales",
    defaultMetrics: ["Gross sales", "Total orders"],
  },
  "Device type": {
    key: "device_type",
    label: "Device type",
    type: "text",
    report: "sessions-by-device-type",
    defaultMetrics: ["Sessions", "Conversion rate"],
  },
};

// Built-in backend report capabilities (apps/core/report_views.py)
const REPORT_CAPS = {
  "total-sales-over-time": { filters: ["product", "channel", "customer_type"], dated: true },
  "average-order-value-over-time": {
    filters: ["product", "channel", "customer_type"],
    dated: true,
  },
  "conversion-rate-over-time": { filters: [], dated: true },
  "new-vs-returning-customers-over-time": { filters: ["channel"], dated: true },
  "total-sales-by-product": { filters: ["product", "channel", "customer_type"], dated: true },
  "total-sales-by-sales-channel": { filters: ["product", "customer_type"], dated: true },
  "sessions-by-referrer": { filters: [], dated: true },
  "sessions-by-device-type": { filters: [], dated: true },
  "first-time-vs-returning-customer-sales": { filters: ["product", "channel"], dated: true },
};

const DATE_PRESETS = {
  Today: (t) => [t, t],
  "Last 7 days": (t) => [addDays(t, -6), t],
  "Last 30 days": (t) => [addDays(t, -29), t],
  "Last 90 days": (t) => [addDays(t, -89), t],
  "This year": (t) => [`${t.slice(0, 4)}-01-01`, t],
  "All time": (t) => [addDays(t, -399), t],
};

const CURRENCIES = [
  { label: "Store default", code: "" },
  { label: "INR ₹", code: "INR" },
  { label: "USD $", code: "USD" },
  { label: "AUD $", code: "AUD" },
  { label: "EUR €", code: "EUR" },
  { label: "GBP £", code: "GBP" },
];

const AVAILABLE_METRICS = Object.keys(METRIC_META);
const AVAILABLE_DIMENSIONS = Object.keys(DIMENSION_META);
const AVAILABLE_VISUALIZATIONS = ["Table", "Bar chart", "Line chart", "Donut chart"];
const FILTER_OPTIONS = [
  { label: "New customers only", param: "customer_type", value: "new" },
  { label: "Returning customers only", param: "customer_type", value: "returning" },
];

const VALID_DATE_PRESETS = new Set(Object.keys(DATE_PRESETS));
const VALID_METRICS = new Set(AVAILABLE_METRICS);
const VALID_DIMENSIONS = new Set(AVAILABLE_DIMENSIONS);
const VALID_FILTERS = new Set(FILTER_OPTIONS.map((f) => f.label));
const VALID_VIZ = new Set(AVAILABLE_VISUALIZATIONS);
const VALID_CURRENCIES = new Set(CURRENCIES.map((c) => c.code));

function readExplorationParams(searchParams) {
  const rawRange = searchParams.get("range");
  const rawCurrency = searchParams.get("currency") || "";
  const rawTab = searchParams.get("tab");
  const rawViz = searchParams.get("viz");
  const rawSortKey = searchParams.get("sort") || "";
  const rawSortDesc = searchParams.get("dir") === "desc";

  return {
    dateRange: rawRange && VALID_DATE_PRESETS.has(rawRange) ? rawRange : "Last 30 days",
    currencyCode: VALID_CURRENCIES.has(rawCurrency) ? rawCurrency : "",
    activeTab: rawTab === "cohorts" ? "cohorts" : "freeform",
    visualizationType: rawViz && VALID_VIZ.has(rawViz) ? rawViz : "Table",
    selectedMetrics: searchParams.getAll("metric").filter((m) => VALID_METRICS.has(m)),
    selectedDimensions: searchParams.getAll("dim").filter((d) => VALID_DIMENSIONS.has(d)),
    selectedFilters: searchParams.getAll("filter").filter((f) => VALID_FILTERS.has(f)),
    sortCol: { key: rawSortKey, desc: rawSortKey ? rawSortDesc : false },
  };
}

function buildExplorationParams({
  dateRange,
  currencyCode,
  activeTab,
  visualizationType,
  selectedMetrics,
  selectedDimensions,
  selectedFilters,
  sortCol,
}) {
  const params = new URLSearchParams();
  if (dateRange && dateRange !== "Last 30 days") params.set("range", dateRange);
  if (currencyCode) params.set("currency", currencyCode);
  if (activeTab && activeTab !== "freeform") params.set("tab", activeTab);
  if (visualizationType && visualizationType !== "Table") params.set("viz", visualizationType);
  for (const m of selectedMetrics) params.append("metric", m);
  for (const d of selectedDimensions) params.append("dim", d);
  for (const f of selectedFilters) params.append("filter", f);
  if (sortCol?.key) {
    params.set("sort", sortCol.key);
    if (sortCol.desc) params.set("dir", "desc");
  }
  return params;
}

const SUGGESTED_PROMPTS = [
  {
    text: "Explore sales trends over time",
    metrics: ["Gross sales", "Net sales", "Total orders"],
    dimensions: ["Date / Day"],
    viz: "Line chart",
  },
  {
    text: "Top products by revenue",
    metrics: ["Gross sales", "Net sales"],
    dimensions: ["Product title"],
    viz: "Table",
  },
  {
    text: "Customer cohort retention rate",
    metrics: ["Returning customer rate"],
    dimensions: ["Date / Day"],
    viz: "Line chart",
  },
  {
    text: "Sessions by traffic source",
    metrics: ["Sessions", "Conversion rate"],
    dimensions: ["Referrer source"],
    viz: "Bar chart",
  },
];

function formatCell(type, value, currencyCode, hourly) {
  if (value === null || value === undefined || value === "") return "—";
  if (type === "money") return formatMoney(value, currencyCode);
  if (type === "number") return whole(value);
  if (type === "percent") return percent(value);
  if (type === "date")
    return hourly ? bucketLabel(value, true) : shortDate(String(value).slice(0, 10));
  return String(value);
}

function resolveExplorationPlan(selectedMetrics, selectedDimensions) {
  const nonDateDims = selectedDimensions.filter((d) => d !== "Date / Day");
  const primaryDimName = nonDateDims[0] || selectedDimensions[0] || "Date / Day";
  const dim = DIMENSION_META[primaryDimName] || DIMENSION_META["Date / Day"];

  const effectiveMetrics =
    selectedMetrics.length > 0 ? selectedMetrics : dim.defaultMetrics || ["Gross sales"];

  if (nonDateDims.length > 0) {
    const reportId = dim.report;
    return {
      mode: "dimension",
      primaryDim: dim,
      reportIds: [reportId],
      requestedMetrics: effectiveMetrics.map((m) => METRIC_META[m]).filter(Boolean),
    };
  }

  const metricSpecs = effectiveMetrics.map((m) => METRIC_META[m]).filter(Boolean);
  const reportIds = Array.from(new Set(metricSpecs.map((m) => m.report)));
  return {
    mode: "time",
    primaryDim: DIMENSION_META["Date / Day"],
    reportIds: reportIds.length ? reportIds : ["total-sales-over-time"],
    requestedMetrics: metricSpecs,
  };
}

function buildApiFilters(reportId, selectedFilters) {
  const allowed = REPORT_CAPS[reportId]?.filters || [];
  const params = {};
  for (const label of selectedFilters) {
    const opt = FILTER_OPTIONS.find((f) => f.label === label);
    if (opt && allowed.includes(opt.param)) {
      params[opt.param] = opt.value;
    }
  }
  return params;
}

function combineReportResponses(plan, responses) {
  const first = responses[0]?.data;
  if (!first) return null;

  const currencyCode = first.currency_code || "INR";
  const timezone = first.timezone;
  const hourly = first.interval === "hour";

  if (plan.mode === "dimension") {
    const availableCols = new Map((first.columns || []).map((c) => [c.key, c]));
    const dimCol = availableCols.get(plan.primaryDim.key) || first.columns?.[0];
    const columns = [];
    if (dimCol) columns.push({ ...dimCol, label: plan.primaryDim.label });

    const unsupported = [];
    for (const spec of plan.requestedMetrics) {
      if (availableCols.has(spec.key)) {
        columns.push({ key: spec.key, label: spec.label, type: spec.type });
      } else {
        unsupported.push(spec.label);
      }
    }

    // Fallback: if the user selected Product title + Total orders, show product Units sold and Gross sales
    // rather than an empty metric set or mislabeled count.
    if (columns.length <= 1) {
      for (const fallbackCol of first.columns || []) {
        if (
          fallbackCol.key !== dimCol?.key &&
          fallbackCol.type !== "text" &&
          fallbackCol.type !== "date"
        ) {
          columns.push(fallbackCol);
        }
      }
    }

    return {
      columns,
      rows: first.rows || [],
      totals: first.totals || {},
      currencyCode,
      timezone,
      hourly,
      rowCount: first.row_count ?? (first.rows || []).length,
      unsupportedNote: unsupported.length
        ? `${unsupported.join(", ")} ${unsupported.length > 1 ? "are" : "is"} not available by ${plan.primaryDim.label}; showing ${plan.primaryDim.label} metrics instead.`
        : "",
    };
  }

  // Merge time-series reports by bucket date
  const columns = [
    { key: "date", label: "Date / Day", type: "date" },
    ...plan.requestedMetrics.map((m) => ({ key: m.key, label: m.label, type: m.type })),
  ];
  const byDate = new Map();
  const totals = {};

  for (const res of responses) {
    const d = res.data;
    if (!d) continue;
    Object.assign(totals, d.totals || {});
    for (const row of d.rows || []) {
      const existing = byDate.get(row.date) || { date: row.date };
      Object.assign(existing, row);
      byDate.set(row.date, existing);
    }
  }

  const rows = Array.from(byDate.values()).sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
  );
  return {
    columns,
    rows,
    totals,
    currencyCode,
    timezone,
    hourly,
    rowCount: rows.length,
    unsupportedNote: "",
  };
}

function ExplorationBarChart({ rows, labelKey, valueCol, currencyCode, hourly }) {
  const points = rows
    .map((r) => ({
      label: formatCell(labelKey.type, r[labelKey.key], currencyCode, hourly),
      value: Number(r[valueCol.key]) || 0,
    }))
    .filter((p) => p.value > 0)
    .slice(0, 15);
  if (!points.length) {
    return <EmptyState>No non-zero values to chart for this date range</EmptyState>;
  }
  const max = Math.max(...points.map((p) => p.value), 1);
  return (
    <ul className="space-y-3" aria-label="Bar chart">
      {points.map((p, idx) => (
        <li key={`${p.label}-${idx}`}>
          <div className="flex items-center justify-between gap-3 text-[13px]">
            <span className="truncate text-ink">{p.label}</span>
            <span className="shrink-0 font-semibold text-ink tabular-nums">
              {formatCell(valueCol.type, p.value, currencyCode, hourly)}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100">
            <div
              className="h-2 rounded-full bg-violet-600"
              style={{ width: `${Math.max((p.value / max) * 100, 2)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

const DONUT_COLORS = ["#7C3AED", "#EA580C", "#0EA5E9", "#10B981", "#F59E0B", "#64748B"];

function ExplorationDonutChart({ rows, labelCol, valueCol, currencyCode, hourly }) {
  const slices = rows
    .map((r) => ({
      label: formatCell(labelCol.type, r[labelCol.key], currencyCode, hourly),
      value: Math.max(Number(r[valueCol.key]) || 0, 0),
    }))
    .filter((s) => s.value > 0);
  if (!slices.length) {
    return <EmptyState>No positive values to plot in a donut chart</EmptyState>;
  }
  const sorted = [...slices].sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((sum, s) => sum + s.value, 0);
  if (rest > 0) top.push({ label: "Other", value: rest });
  const total = top.reduce((sum, s) => sum + s.value, 0) || 1;
  const r = 58;
  const c = 2 * Math.PI * r;
  const segments = top.reduce((acc, slice, i) => {
    const prev = acc[i - 1];
    const offset = prev ? prev.offset + prev.len : 0;
    const len = (slice.value / total) * c;
    return [
      ...acc,
      {
        ...slice,
        len,
        offset,
        color: DONUT_COLORS[i % DONUT_COLORS.length],
      },
    ];
  }, []);

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
      <svg viewBox="0 0 160 160" className="h-44 w-44 shrink-0" role="img" aria-label="Donut chart">
        <g transform="rotate(-90 80 80)">
          {segments.map((seg, i) => (
            <circle
              key={`${seg.label}-${i}`}
              cx="80"
              cy="80"
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth="24"
              strokeDasharray={`${seg.len} ${c - seg.len}`}
              strokeDashoffset={-seg.offset}
            />
          ))}
        </g>
      </svg>
      <ul className="w-full space-y-2 text-[13px]">
        {top.map((slice, i) => (
          <li key={`${slice.label}-${i}`} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                aria-hidden="true"
              />
              <span className="truncate text-ink">{slice.label}</span>
            </span>
            <span className="shrink-0 font-semibold text-ink tabular-nums">
              {formatCell(valueCol.type, slice.value, currencyCode, hourly)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AdminReportExploration() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [initialConfig] = useState(() => ({
    ...readExplorationParams(searchParams),
    raw: searchParams.toString(),
  }));

  // Toolbar & controls state
  const [dateRange, setDateRange] = useState(initialConfig.dateRange);
  const [currencyCode, setCurrencyCode] = useState(initialConfig.currencyCode);
  const [timeZone, setTimeZone] = useState(undefined);
  const [showControls, setShowControls] = useState(true);
  const [activeTab, setActiveTab] = useState(initialConfig.activeTab); // "freeform" | "cohorts"
  const [searchExploration, setSearchExploration] = useState("");
  const [isExplorationDropdownOpen, setIsExplorationDropdownOpen] = useState(false);

  // Dropdown states
  const [isDateMenuOpen, setIsDateMenuOpen] = useState(false);
  const [isCurrencyMenuOpen, setIsCurrencyMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [notice, setNotice] = useState(null);

  // Configuration panel expandable sections: "metrics" | "dimensions" | "visualization" | "filters" | null
  const [expandedSection, setExpandedSection] = useState(null);

  // Active selections
  const [selectedMetrics, setSelectedMetrics] = useState(initialConfig.selectedMetrics);
  const [selectedDimensions, setSelectedDimensions] = useState(initialConfig.selectedDimensions);
  const [visualizationType, setVisualizationType] = useState(initialConfig.visualizationType);
  const [selectedFilters, setSelectedFilters] = useState(initialConfig.selectedFilters);
  const [sortCol, setSortCol] = useState(initialConfig.sortCol);
  const [reloadKey, setReloadKey] = useState(0);

  // Report fetch state
  const [reportState, setReportState] = useState({
    key: "",
    error: "",
    data: null,
  });

  // Refs for outside click
  const dateMenuRef = useRef(null);
  const currencyMenuRef = useRef(null);
  const moreMenuRef = useRef(null);
  const explorationDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dateMenuRef.current && !dateMenuRef.current.contains(event.target)) {
        setIsDateMenuOpen(false);
      }
      if (currencyMenuRef.current && !currencyMenuRef.current.contains(event.target)) {
        setIsCurrencyMenuOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target)) {
        setIsMoreMenuOpen(false);
      }
      if (
        explorationDropdownRef.current &&
        !explorationDropdownRef.current.contains(event.target)
      ) {
        setIsExplorationDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const showToast = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  };

  const handleReset = () => {
    setSelectedMetrics([]);
    setSelectedDimensions([]);
    setSelectedFilters([]);
    setSearchExploration("");
    setSortCol({ key: "", desc: false });
    setExpandedSection(null);
    setReportState({ key: "", error: "", data: null });
    showToast("Exploration reset.");
  };

  const toggleSection = (sectionName) => {
    setExpandedSection((prev) => (prev === sectionName ? null : sectionName));
  };

  const handleToggleMetric = (metric) => {
    setSelectedMetrics((prev) =>
      prev.includes(metric) ? prev.filter((m) => m !== metric) : [...prev, metric]
    );
  };

  const handleToggleDimension = (dim) => {
    setSelectedDimensions((prev) =>
      prev.includes(dim) ? prev.filter((d) => d !== dim) : [...prev, dim]
    );
  };

  const hasSelection = selectedMetrics.length > 0 || selectedDimensions.length > 0;
  const today = useMemo(() => todayIn(timeZone), [timeZone]);
  const [from, to] = useMemo(() => {
    const fn = DATE_PRESETS[dateRange] || DATE_PRESETS["Last 30 days"];
    return fn(today);
  }, [dateRange, today]);

  const plan = useMemo(
    () => (hasSelection ? resolveExplorationPlan(selectedMetrics, selectedDimensions) : null),
    [hasSelection, selectedMetrics, selectedDimensions]
  );

  const serializedParams = useMemo(
    () =>
      buildExplorationParams({
        dateRange,
        currencyCode,
        activeTab,
        visualizationType,
        selectedMetrics,
        selectedDimensions,
        selectedFilters,
        sortCol,
      }).toString(),
    [
      dateRange,
      currencyCode,
      activeTab,
      visualizationType,
      selectedMetrics,
      selectedDimensions,
      selectedFilters,
      sortCol,
    ]
  );

  const lastSyncedParamsRef = useRef(initialConfig.raw);
  useEffect(() => {
    if (lastSyncedParamsRef.current === serializedParams) return;
    lastSyncedParamsRef.current = serializedParams;
    setSearchParams(serializedParams ? new URLSearchParams(serializedParams) : {}, {
      replace: true,
    });
  }, [serializedParams, setSearchParams]);

  const filtersKey = useMemo(() => JSON.stringify(selectedFilters), [selectedFilters]);
  const planIdsKey = plan ? plan.reportIds.join(",") : "";
  const requestKey = plan
    ? `${planIdsKey}|${from}|${to}|${currencyCode}|${filtersKey}|${reloadKey}`
    : "";

  useEffect(() => {
    let active = true;
    if (!plan || !requestKey) {
      return undefined;
    }

    Promise.all(
      plan.reportIds.map((id) => {
        const filterParams = buildApiFilters(id, selectedFilters);
        const query = reportQuery({
          from,
          to,
          compare: "none",
          ...(currencyCode ? { currency: currencyCode } : {}),
          ...filterParams,
        });
        return apiGet(`/api/v1/reports/${id}/?${query}`);
      })
    )
      .then((results) => {
        if (!active) return;
        const failed = results.find((r) => !r.ok);
        if (failed) {
          setReportState({
            key: requestKey,
            error: failed.error || "Could not load exploration data.",
            data: null,
          });
          return;
        }
        const combined = combineReportResponses(plan, results);
        if (combined?.timezone) {
          setTimeZone((prev) => (combined.timezone !== prev ? combined.timezone : prev));
        }
        setReportState({ key: requestKey, error: "", data: combined });
      })
      .catch((err) => {
        if (!active) return;
        setReportState({
          key: requestKey,
          error: err?.message || "Could not load exploration data.",
          data: null,
        });
      });

    return () => {
      active = false;
    };
  }, [plan, from, to, currencyCode, selectedFilters, requestKey]);

  const applyPromptQuery = (raw) => {
    const q = raw.toLowerCase();
    const matchedMetrics = AVAILABLE_METRICS.filter((m) =>
      q.includes(m.toLowerCase().split(" ")[0])
    );
    const matchedDims = AVAILABLE_DIMENSIONS.filter((d) =>
      q.includes(d.toLowerCase().split(" ")[0])
    );
    if (matchedMetrics.length) setSelectedMetrics(matchedMetrics);
    if (matchedDims.length) setSelectedDimensions(matchedDims);
    if (!matchedMetrics.length && !matchedDims.length) {
      showToast("Select metrics or dimensions on the right panel to build your report.");
    }
  };

  const isLoading = Boolean(requestKey) && reportState.key !== requestKey;
  const activeError = requestKey && reportState.key === requestKey ? reportState.error : "";
  const data = requestKey ? reportState.data : null;

  const handleRefresh = () => {
    if (isLoading || !hasSelection) return;
    setReloadKey((k) => k + 1);
  };
  const activeCurrency = currencyCode || data?.currencyCode || "INR";
  const currencyLabel = useMemo(() => {
    const chosen = CURRENCIES.find((c) => c.code === currencyCode);
    if (!chosen) return activeCurrency;
    return chosen.code ? chosen.label : `Store default (${data?.currencyCode || "…"})`;
  }, [currencyCode, activeCurrency, data?.currencyCode]);

  const sortedRows = useMemo(() => {
    const rows = data?.rows || [];
    if (!sortCol.key) return rows;
    const copy = [...rows];
    copy.sort((a, b) => {
      const va = a[sortCol.key];
      const vb = b[sortCol.key];
      const na = Number(va);
      const nb = Number(vb);
      const cmp =
        va !== "" && vb !== "" && !Number.isNaN(na) && !Number.isNaN(nb)
          ? na - nb
          : String(va ?? "").localeCompare(String(vb ?? ""));
      return sortCol.desc ? -cmp : cmp;
    });
    return copy;
  }, [data?.rows, sortCol]);

  const toggleSort = (key) => {
    setSortCol((prev) => (prev.key === key ? { key, desc: !prev.desc } : { key, desc: true }));
  };

  const primaryMetricCol = useMemo(
    () => (data?.columns || []).find((c) => c.type !== "text" && c.type !== "date") || null,
    [data?.columns]
  );
  const labelCol = data?.columns?.[0] || null;

  return (
    <div
      className="min-h-screen overflow-x-clip bg-slate-100 text-ink font-sans"
      style={{ overflowX: "clip" }}
    >
      <AdminHeader />

      {/* FEEDBACK TOAST */}
      {notice && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-3 text-[13px] font-medium text-white shadow-xl transition-all animate-in fade-in slide-in-from-bottom-2"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="ml-2 text-slate-400 hover:text-white"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* BODY LAYOUT */}
      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        <AdminSidebar />

        <main className="min-w-0 max-w-full flex-1 p-4 sm:p-6 lg:p-7 admin-help-pad">
          {/* TOP TOOLBAR */}
          <div className="mb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200 hover:text-orange-600 transition-colors"
                  title="Back"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                </button>

                <Icon name="chevron-right" className="h-4 w-4 text-slate-400" />

                <h1 className="text-[19px] sm:text-[20px] font-semibold text-ink tracking-tight">
                  New exploration
                </h1>

                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={isLoading}
                  title="Refresh exploration"
                  aria-label="Refresh exploration"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-orange-600 shadow-2xs transition-colors disabled:opacity-50"
                >
                  <RotateCw
                    className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
                    strokeWidth={2}
                  />
                </button>

                <div className="relative inline-block" ref={moreMenuRef}>
                  <button
                    type="button"
                    onClick={() => setIsMoreMenuOpen((prev) => !prev)}
                    title="More options"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-orange-600 shadow-2xs transition-colors"
                  >
                    <MoreHorizontal className="h-4 w-4" strokeWidth={2} />
                  </button>

                  {isMoreMenuOpen && (
                    <div className="absolute left-0 top-full z-40 mt-1 min-w-[170px] rounded-xl border border-slate-200 bg-white p-1 text-left shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          handleRefresh();
                        }}
                        className="flex w-full items-center rounded-lg px-3 py-1.5 text-[13px] text-ink hover:bg-slate-100"
                      >
                        Refresh data
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          handleReset();
                        }}
                        className="flex w-full items-center rounded-lg px-3 py-1.5 text-[13px] text-orange-700 hover:bg-orange-50"
                      >
                        Discard exploration
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => showToast("Annotations feature.")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-[rgba(24,24,27,0.12)] hover:text-orange-600 transition-colors"
                >
                  <MessageSquare className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Annotations</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowControls((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow-xs transition-colors ${
                    showControls
                      ? "bg-slate-300 text-ink hover:bg-[rgba(24,24,27,0.22)]"
                      : "bg-white border border-slate-300 text-slate-600 hover:bg-slate-100"
                  }`}
                  aria-pressed={showControls}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-ink" strokeWidth={2} />
                  <span>Controls</span>
                </button>
              </div>
            </div>

            {/* Row 2: Date Selector & Currency Selector */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <div className="relative inline-block" ref={dateMenuRef}>
                <button
                  type="button"
                  aria-label="Date range"
                  onClick={() => setIsDateMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-ink shadow-2xs hover:bg-[rgba(24,24,27,0.12)] transition-colors"
                >
                  <Calendar className="h-3.5 w-3.5 text-slate-500" strokeWidth={2} />
                  <span>{dateRange}</span>
                  <ChevronDown className="h-3 w-3 text-slate-500" strokeWidth={2} />
                </button>

                {isDateMenuOpen && (
                  <div className="absolute left-0 top-full z-40 mt-1 min-w-[160px] rounded-xl border border-slate-200 bg-white p-1 text-left shadow-lg">
                    {Object.keys(DATE_PRESETS).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setDateRange(preset);
                          setIsDateMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[13px] ${
                          dateRange === preset
                            ? "bg-slate-100 font-semibold text-ink"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span>{preset}</span>
                        {dateRange === preset && <Icon name="check" className="h-3.5 w-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative inline-block" ref={currencyMenuRef}>
                <button
                  type="button"
                  aria-label="Currency"
                  onClick={() => setIsCurrencyMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-ink shadow-2xs hover:bg-[rgba(24,24,27,0.12)] transition-colors"
                >
                  <Icon name="credit-card" className="h-3.5 w-3.5 text-slate-500" />
                  <span>{currencyLabel}</span>
                </button>

                {isCurrencyMenuOpen && (
                  <div className="absolute left-0 top-full z-40 mt-1 min-w-[155px] rounded-xl border border-slate-200 bg-white p-1 text-left shadow-lg">
                    {CURRENCIES.map((curr) => (
                      <button
                        key={curr.label}
                        type="button"
                        onClick={() => {
                          setCurrencyCode(curr.code);
                          setIsCurrencyMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[13px] ${
                          currencyCode === curr.code
                            ? "bg-slate-100 font-semibold text-ink"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span>{curr.label}</span>
                        {currencyCode === curr.code && (
                          <Icon name="check" className="h-3.5 w-3.5" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {hasSelection && (
                <span className={smallLabel}>
                  {rangeLabel(from, to)}
                  {data?.timezone ? ` · ${data.timezone}` : ""}
                </span>
              )}
            </div>
          </div>

          {/* MAIN TWO-COLUMN CONTENT AREA */}
          <div className="flex flex-col lg:flex-row items-start gap-4">
            {/* LEFT COLUMN: PROMPT FIELD + RESULTS WORKSPACE */}
            <div className="min-w-0 flex-1 w-full space-y-3">
              <div
                className="relative rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-2xs"
                ref={explorationDropdownRef}
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setIsExplorationDropdownOpen(false);
                    applyPromptQuery(searchExploration);
                  }}
                  className="flex items-center gap-3"
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white">
                    <Bot className="h-4 w-4" strokeWidth={2} />
                  </div>

                  <input
                    type="text"
                    value={searchExploration}
                    onChange={(e) => setSearchExploration(e.target.value)}
                    onFocus={() => setIsExplorationDropdownOpen(true)}
                    placeholder="What do you want to explore?"
                    className="w-full bg-transparent text-[14px] text-ink placeholder:text-slate-500 outline-none"
                  />

                  <button
                    type="button"
                    onClick={() => setIsExplorationDropdownOpen((prev) => !prev)}
                    className="text-slate-500 hover:text-orange-600 p-1 transition-colors"
                    aria-label="Toggle exploration dropdown"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        isExplorationDropdownOpen ? "rotate-180" : ""
                      }`}
                      strokeWidth={2}
                    />
                  </button>
                </form>

                {isExplorationDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full z-40 mt-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                    <p className="px-3 py-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      Suggested prompts
                    </p>
                    {SUGGESTED_PROMPTS.map((sug) => (
                      <button
                        key={sug.text}
                        type="button"
                        onClick={() => {
                          setSearchExploration(sug.text);
                          setSelectedMetrics(sug.metrics);
                          setSelectedDimensions(sug.dimensions);
                          setVisualizationType(sug.viz);
                          setIsExplorationDropdownOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] text-ink hover:bg-slate-100 transition-colors"
                      >
                        <Icon name="sparkle" className="h-4 w-4" />
                        <span>{sug.text}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Central Workspace Card */}
              <div className="min-h-[580px] rounded-2xl border border-slate-200 bg-white shadow-2xs p-6 transition-all">
                {!hasSelection ? (
                  <div className="flex min-h-[516px] flex-col items-center justify-center text-center">
                    <div className="relative mb-4 flex h-28 w-28 items-center justify-center rounded-full bg-slate-100">
                      <svg className="h-16 w-12 drop-shadow-2xs" viewBox="0 0 48 64" fill="none">
                        <rect
                          x="2"
                          y="2"
                          width="44"
                          height="60"
                          rx="4"
                          fill="white"
                          stroke="rgba(24,24,27,0.22)"
                          strokeWidth="1.8"
                        />
                        <rect
                          x="11"
                          y="16"
                          width="5"
                          height="12"
                          rx="1"
                          fill="rgba(24,24,27,0.5)"
                        />
                        <rect
                          x="21"
                          y="10"
                          width="6"
                          height="18"
                          rx="1"
                          fill="rgba(24,24,27,0.78)"
                        />
                        <rect
                          x="32"
                          y="14"
                          width="5"
                          height="14"
                          rx="1"
                          fill="rgba(24,24,27,0.5)"
                        />
                        <line
                          x1="8"
                          y1="36"
                          x2="40"
                          y2="36"
                          stroke="rgba(24,24,27,0.12)"
                          strokeWidth="1.5"
                        />
                        <line
                          x1="8"
                          y1="44"
                          x2="40"
                          y2="44"
                          stroke="rgba(24,24,27,0.12)"
                          strokeWidth="1.5"
                        />
                        <line
                          x1="8"
                          y1="52"
                          x2="40"
                          y2="52"
                          stroke="rgba(24,24,27,0.12)"
                          strokeWidth="1.5"
                        />
                        <line
                          x1="18"
                          y1="36"
                          x2="18"
                          y2="56"
                          stroke="rgba(24,24,27,0.12)"
                          strokeWidth="1.5"
                        />
                        <line
                          x1="28"
                          y1="36"
                          x2="28"
                          y2="56"
                          stroke="rgba(24,24,27,0.12)"
                          strokeWidth="1.5"
                        />
                      </svg>
                    </div>
                    <p className="text-[14px] font-medium text-slate-500">
                      Add a metric to see results
                    </p>
                  </div>
                ) : activeError ? (
                  <div
                    role="alert"
                    className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-center"
                  >
                    <p className="max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                      {activeError}
                    </p>
                    <button
                      type="button"
                      onClick={handleRefresh}
                      className="rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-black"
                    >
                      Retry
                    </button>
                  </div>
                ) : isLoading && !data ? (
                  <div
                    role="status"
                    className="flex min-h-[320px] items-center justify-center text-sm text-slate-500"
                  >
                    Loading exploration results…
                  </div>
                ) : data ? (
                  <div className="space-y-5">
                    {/* Active configuration pills & status */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedMetrics.map((m) => (
                          <span
                            key={m}
                            className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800"
                          >
                            {m}
                          </span>
                        ))}
                        {selectedDimensions.map((d) => (
                          <span
                            key={d}
                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-ink"
                          >
                            by {d}
                          </span>
                        ))}
                      </div>
                      <span role={isLoading ? "status" : undefined} className={smallLabel}>
                        {isLoading ? "Refreshing…" : `${data.rowCount} rows · ${visualizationType}`}
                      </span>
                    </div>

                    {data.unsupportedNote && (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        {data.unsupportedNote}
                      </p>
                    )}

                    {/* Summary totals bar */}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {data.columns
                        .filter((c) => c.type !== "text" && c.type !== "date")
                        .map((c) => (
                          <div key={c.key} className="rounded-xl bg-slate-50 p-3.5">
                            <p className="text-xs font-medium text-slate-600">{c.label}</p>
                            <p className="mt-1 text-lg font-bold text-ink tabular-nums">
                              {data.totals[c.key] === undefined
                                ? "—"
                                : formatCell(
                                    c.type,
                                    data.totals[c.key],
                                    data.currencyCode,
                                    data.hourly
                                  )}
                            </p>
                          </div>
                        ))}
                    </div>

                    {/* Visualization area */}
                    {sortedRows.length === 0 ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 py-12">
                        <EmptyState>No records found for this date range</EmptyState>
                      </div>
                    ) : visualizationType === "Line chart" &&
                      primaryMetricCol &&
                      labelCol?.type === "date" ? (
                      <div>
                        <h2 className={`mb-3 ${cardHeading}`}>{primaryMetricCol.label}</h2>
                        <LineChart
                          series={sortedRows.map((r) => ({
                            bucket: r[labelCol.key],
                            v: r[primaryMetricCol.key],
                          }))}
                          field="v"
                          format={(v, compact) =>
                            compact && primaryMetricCol.type === "money" && Number(v) >= 1000
                              ? `${Math.round(Number(v) / 1000)}k`
                              : formatCell(primaryMetricCol.type, v, data.currencyCode, data.hourly)
                          }
                          hourly={data.hourly}
                        />
                      </div>
                    ) : visualizationType === "Bar chart" && primaryMetricCol && labelCol ? (
                      <div>
                        <h2 className={`mb-3 ${cardHeading}`}>{primaryMetricCol.label}</h2>
                        <ExplorationBarChart
                          rows={sortedRows}
                          labelKey={labelCol}
                          valueCol={primaryMetricCol}
                          currencyCode={data.currencyCode}
                          hourly={data.hourly}
                        />
                      </div>
                    ) : visualizationType === "Donut chart" && primaryMetricCol && labelCol ? (
                      <div>
                        <h2 className={`mb-3 ${cardHeading}`}>{primaryMetricCol.label}</h2>
                        <ExplorationDonutChart
                          rows={sortedRows}
                          labelCol={labelCol}
                          valueCol={primaryMetricCol}
                          currencyCode={data.currencyCode}
                          hourly={data.hourly}
                        />
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full min-w-120 text-left text-[13px]">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                              {data.columns.map((c) => (
                                <th
                                  key={c.key}
                                  className={`px-4 py-3 font-medium ${
                                    c.type === "text" || c.type === "date" ? "" : "text-right"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => toggleSort(c.key)}
                                    className="inline-flex items-center gap-1 hover:text-orange-600"
                                  >
                                    {c.label}
                                    {sortCol.key === c.key &&
                                      (sortCol.desc ? (
                                        <Icon name="arrow-down" className="h-3 w-3" />
                                      ) : (
                                        <Icon name="arrow-up" className="h-3 w-3" />
                                      ))}
                                  </button>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {sortedRows.map((row, idx) => (
                              <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                                {data.columns.map((c) => (
                                  <td
                                    key={c.key}
                                    className={`px-4 py-2.5 ${
                                      c.type === "text" || c.type === "date"
                                        ? "text-ink"
                                        : "text-right tabular-nums"
                                    }`}
                                  >
                                    {formatCell(c.type, row[c.key], data.currencyCode, data.hourly)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                            <tr className="bg-slate-50 font-semibold">
                              {data.columns.map((c, idx) => (
                                <td
                                  key={c.key}
                                  className={`px-4 py-3 ${
                                    c.type === "text" || c.type === "date"
                                      ? ""
                                      : "text-right tabular-nums"
                                  }`}
                                >
                                  {idx === 0
                                    ? "Total"
                                    : data.totals[c.key] === undefined
                                      ? ""
                                      : formatCell(
                                          c.type,
                                          data.totals[c.key],
                                          data.currencyCode,
                                          data.hourly
                                        )}
                                </td>
                              ))}
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            {/* RIGHT CONFIGURATION PANEL */}
            {showControls && (
              <div className="w-full lg:w-[280px] shrink-0 animate-in fade-in duration-150">
                <div className="flex">
                  <button
                    type="button"
                    onClick={() => setActiveTab("freeform")}
                    className={`relative flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs rounded-t-xl transition-colors ${
                      activeTab === "freeform"
                        ? "bg-white font-semibold text-ink border-t border-l border-r border-slate-200"
                        : "bg-slate-100 font-medium text-slate-500 hover:bg-[rgba(24,24,27,0.12)]"
                    }`}
                  >
                    <BarChart2 className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Freeform</span>
                    {activeTab === "freeform" && (
                      <span className="absolute -bottom-px left-0 right-0 h-0.5 bg-sky-400 rounded-full" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("cohorts");
                      if (!selectedMetrics.includes("Returning customer rate")) {
                        setSelectedMetrics(["Returning customer rate"]);
                        setSelectedDimensions(["Date / Day"]);
                      }
                    }}
                    className={`relative flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs rounded-t-xl transition-colors ${
                      activeTab === "cohorts"
                        ? "bg-white font-semibold text-ink border-t border-l border-r border-slate-200"
                        : "bg-slate-100 font-medium text-slate-500 hover:bg-[rgba(24,24,27,0.12)]"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Cohorts</span>
                    {activeTab === "cohorts" && (
                      <span className="absolute -bottom-px left-0 right-0 h-0.5 bg-sky-400 rounded-full" />
                    )}
                  </button>
                </div>

                {/* CONFIGURATION PANEL BODY */}
                <div className="rounded-b-2xl rounded-tr-2xl border border-slate-200 bg-white p-3 space-y-2.5 shadow-2xs">
                  {/* SECTION 1: METRICS */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleSection("metrics")}
                      className="w-full group flex items-center justify-between rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-ink hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      <span>Metrics</span>
                      <span className="text-base font-normal text-slate-500 group-hover:text-orange-600">
                        {expandedSection === "metrics" ? "−" : "+"}
                      </span>
                    </button>

                    {expandedSection === "metrics" && (
                      <div className="mt-2 space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs animate-in fade-in">
                        <p className="px-2 py-1 text-[11px] font-semibold text-slate-400 uppercase">
                          Available metrics
                        </p>
                        {AVAILABLE_METRICS.map((metric) => {
                          const isSelected = selectedMetrics.includes(metric);
                          return (
                            <button
                              key={metric}
                              type="button"
                              onClick={() => handleToggleMetric(metric)}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                                isSelected
                                  ? "bg-ink text-white font-medium"
                                  : "text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              <span>{metric}</span>
                              {isSelected && <Icon name="check" className="h-3.5 w-3.5" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* SECTION 2: DIMENSIONS */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleSection("dimensions")}
                      className="w-full group flex items-center justify-between rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-ink hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      <span>Dimensions</span>
                      <span className="text-base font-normal text-slate-500 group-hover:text-orange-600">
                        {expandedSection === "dimensions" ? "−" : "+"}
                      </span>
                    </button>

                    {expandedSection === "dimensions" && (
                      <div className="mt-2 space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs animate-in fade-in">
                        <p className="px-2 py-1 text-[11px] font-semibold text-slate-400 uppercase">
                          Available dimensions
                        </p>
                        {AVAILABLE_DIMENSIONS.map((dim) => {
                          const isSelected = selectedDimensions.includes(dim);
                          return (
                            <button
                              key={dim}
                              type="button"
                              onClick={() => handleToggleDimension(dim)}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                                isSelected
                                  ? "bg-ink text-white font-medium"
                                  : "text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              <span>{dim}</span>
                              {isSelected && <Icon name="check" className="h-3.5 w-3.5" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* SECTION 3: VISUALIZATION */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleSection("visualization")}
                      className="w-full group flex items-center justify-between rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-ink hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      <span>Visualization</span>
                    </button>

                    {expandedSection === "visualization" && (
                      <div className="mt-2 space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs animate-in fade-in">
                        <p className="px-2 py-1 text-[11px] font-semibold text-slate-400 uppercase">
                          Select visualization
                        </p>
                        {AVAILABLE_VISUALIZATIONS.map((type) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => {
                              setVisualizationType(type);
                              toggleSection("visualization");
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                              visualizationType === type
                                ? "bg-ink text-white font-medium"
                                : "text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <span>{type}</span>
                            {visualizationType === type && (
                              <Icon name="check" className="h-3.5 w-3.5" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SECTION 4: FILTERS */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleSection("filters")}
                      className="w-full group flex items-center justify-between rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-ink hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      <span>Filters</span>
                      <span className="text-base font-normal text-slate-500 group-hover:text-orange-600">
                        {expandedSection === "filters" ? "−" : "+"}
                      </span>
                    </button>

                    {expandedSection === "filters" && (
                      <div className="mt-2 space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs animate-in fade-in">
                        <p className="px-2 py-1 text-[11px] font-semibold text-slate-400 uppercase">
                          Customer filters
                        </p>
                        {FILTER_OPTIONS.map((filter) => {
                          const isSelected = selectedFilters.includes(filter.label);
                          return (
                            <button
                              key={filter.label}
                              type="button"
                              onClick={() => {
                                setSelectedFilters((prev) =>
                                  prev.includes(filter.label) ? [] : [filter.label]
                                );
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                                isSelected
                                  ? "bg-ink text-white font-medium"
                                  : "text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              <span>{filter.label}</span>
                              {isSelected && <Icon name="check" className="h-3.5 w-3.5" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
