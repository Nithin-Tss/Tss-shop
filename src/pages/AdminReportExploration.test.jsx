import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import AdminReportExploration from "@/pages/AdminReportExploration";
import { apiGet } from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    apiGet: vi.fn(),
  };
});

function setSession() {
  window.localStorage.setItem(
    "store_session",
    JSON.stringify({
      token: "test-token",
      refresh: "test-refresh",
      user: { email: "owner@example.com", firstName: "Store", lastName: "Owner" },
      stores: [
        {
          storeId: "store-1",
          storeName: "Demo Store",
          permissions: ["reports.view"],
        },
      ],
      storeId: "store-1",
    })
  );
  window.localStorage.setItem("tss-store-id", "store-1");
}

function salesOverTimeResponse() {
  return {
    ok: true,
    data: {
      id: "total-sales-over-time",
      currency_code: "INR",
      timezone: "Asia/Kolkata",
      interval: "day",
      columns: [
        { key: "date", label: "Date", type: "date" },
        { key: "orders", label: "Orders", type: "number" },
        { key: "gross_sales", label: "Gross sales", type: "money" },
        { key: "net_sales", label: "Net sales", type: "money" },
        { key: "total_sales", label: "Total sales", type: "money" },
      ],
      rows: [
        {
          date: "2026-11-30T00:00:00+05:30",
          orders: 4,
          gross_sales: "850.00",
          net_sales: "800.00",
          total_sales: "850.00",
        },
        {
          date: "2026-12-01T00:00:00+05:30",
          orders: 2,
          gross_sales: "224.80",
          net_sales: "224.80",
          total_sales: "224.80",
        },
      ],
      totals: {
        orders: 6,
        gross_sales: "1074.80",
        net_sales: "1024.80",
        total_sales: "1074.80",
      },
      row_count: 2,
    },
  };
}

function salesByProductResponse(rows = null) {
  const defaultRows = [
    {
      product: "Silk Scarf",
      units: 5,
      gross_sales: "750.00",
      discounts: "0.00",
      net_sales: "750.00",
      taxes: "0.00",
      total_sales: "750.00",
    },
    {
      product: "Canvas Tote",
      units: 3,
      gross_sales: "324.80",
      discounts: "0.00",
      net_sales: "324.80",
      taxes: "0.00",
      total_sales: "324.80",
    },
  ];
  const actualRows = rows ?? defaultRows;
  return {
    ok: true,
    data: {
      id: "total-sales-by-product",
      currency_code: "INR",
      timezone: "Asia/Kolkata",
      interval: "day",
      columns: [
        { key: "product", label: "Product", type: "text" },
        { key: "units", label: "Units sold", type: "number" },
        { key: "gross_sales", label: "Gross sales", type: "money" },
        { key: "discounts", label: "Discounts", type: "money" },
        { key: "net_sales", label: "Net sales", type: "money" },
        { key: "taxes", label: "Taxes", type: "money" },
        { key: "total_sales", label: "Total sales", type: "money" },
      ],
      rows: actualRows,
      totals: actualRows.length
        ? { units: 8, gross_sales: "1074.80", net_sales: "1074.80", total_sales: "1074.80" }
        : { units: 0, gross_sales: "0.00", net_sales: "0.00", total_sales: "0.00" },
      row_count: actualRows.length,
    },
  };
}

describe("BUG-024 AdminReportExploration metric selection & Table data loading", () => {
  beforeEach(() => {
    if (!Element.prototype.scrollTo) {
      Element.prototype.scrollTo = vi.fn();
    }
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-01T08:00:00Z"));
    setSession();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("shows 'Add a metric to see results' initially, then loads Gross sales and Total orders on Last 30 days", async () => {
    apiGet.mockImplementation(async (path) => {
      if (path.startsWith("/api/v1/reports/total-sales-over-time/")) {
        return salesOverTimeResponse();
      }
      return { ok: true, data: { rows: [], columns: [], totals: {} } };
    });

    render(
      <MemoryRouter>
        <AdminReportExploration />
      </MemoryRouter>
    );

    expect(screen.getByText("Add a metric to see results")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Metrics/i }));
    fireEvent.click(screen.getByRole("button", { name: "Gross sales" }));

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        "/api/v1/reports/total-sales-over-time/?from=2026-11-02&to=2026-12-01&compare=none"
      );
      expect(screen.queryByText("Add a metric to see results")).toBeNull();
      expect(screen.getByRole("table").textContent).toContain("₹850.00");
      expect(screen.getByRole("table").textContent).toContain("₹1,074.80");
    });

    // Switch / add Total orders and change date range to Last 7 days
    fireEvent.click(screen.getByRole("button", { name: "Total orders" }));
    fireEvent.click(screen.getByRole("button", { name: "Date range" }));
    fireEvent.click(screen.getByRole("button", { name: "Last 7 days" }));

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        "/api/v1/reports/total-sales-over-time/?from=2026-11-25&to=2026-12-01&compare=none"
      );
      expect(screen.getByRole("table").textContent).toContain("Total orders");
      expect(screen.getByRole("table").textContent).toContain("6");
    });
  });

  it("loads Product title dimension data and handles empty and API-error states", async () => {
    apiGet
      .mockResolvedValueOnce({ ok: false, error: "Could not load reports." })
      .mockResolvedValueOnce(salesByProductResponse())
      .mockResolvedValueOnce(salesByProductResponse([]));

    render(
      <MemoryRouter>
        <AdminReportExploration />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /Dimensions/i }));
    fireEvent.click(screen.getByRole("button", { name: "Product title" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Could not load reports.");
    expect(screen.queryByText("Add a metric to see results")).toBeNull();

    // Retry succeeds and renders Product title table
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        "/api/v1/reports/total-sales-by-product/?from=2026-11-02&to=2026-12-01&compare=none"
      );
      expect(screen.getByRole("table").textContent).toContain("Silk Scarf");
      expect(screen.getByRole("table").textContent).toContain("Canvas Tote");
    });

    // Switch date range to Today where API returns empty rows
    fireEvent.click(screen.getByRole("button", { name: "Date range" }));
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(await screen.findByText("No records found for this date range")).toBeTruthy();
  });

  it("Refresh preserves metrics, dimensions, date ranges, filters, and Freeform/Cohorts modes while reloading data", async () => {
    let deferNextProductFetch = false;
    let deferredRefresh;
    apiGet.mockImplementation((path) => {
      if (path.startsWith("/api/v1/reports/total-sales-by-product/")) {
        if (deferNextProductFetch) {
          deferNextProductFetch = false;
          return new Promise((resolve) => {
            deferredRefresh = resolve;
          });
        }
        return Promise.resolve(salesByProductResponse());
      }
      if (path.startsWith("/api/v1/reports/total-sales-over-time/")) {
        return Promise.resolve(salesOverTimeResponse());
      }
      if (path.startsWith("/api/v1/reports/new-vs-returning-customers-over-time/")) {
        return Promise.resolve({
          ok: true,
          data: {
            id: "new-vs-returning-customers-over-time",
            currency_code: "INR",
            timezone: "Asia/Kolkata",
            interval: "day",
            columns: [
              { key: "date", label: "Date", type: "date" },
              { key: "returning_rate", label: "Returning customer rate", type: "percent" },
            ],
            rows: [{ date: "2026-11-30T00:00:00+05:30", returning_rate: 25 }],
            totals: { returning_rate: 25 },
            row_count: 1,
          },
        });
      }
      return Promise.resolve({ ok: true, data: { rows: [], columns: [], totals: {} } });
    });

    render(
      <MemoryRouter>
        <AdminReportExploration />
      </MemoryRouter>
    );

    // Select Last 7 days, Gross sales, Total orders, Product title, and a customer filter in Freeform mode
    fireEvent.click(screen.getByRole("button", { name: "Date range" }));
    fireEvent.click(screen.getByRole("button", { name: "Last 7 days" }));
    fireEvent.click(screen.getByRole("button", { name: /Metrics/i }));
    fireEvent.click(screen.getByRole("button", { name: "Gross sales" }));
    fireEvent.click(screen.getByRole("button", { name: "Total orders" }));
    fireEvent.click(screen.getByRole("button", { name: /Dimensions/i }));
    fireEvent.click(screen.getByRole("button", { name: "Product title" }));
    fireEvent.click(screen.getByRole("button", { name: /Filters/i }));
    fireEvent.click(screen.getByRole("button", { name: "Returning customers only" }));

    await waitFor(() => {
      expect(screen.getByRole("table").textContent).toContain("Silk Scarf");
    });

    // Click Refresh: preserves state, prevents duplicate requests while loading, and shows loading indicator
    const callsBefore = apiGet.mock.calls.length;
    deferNextProductFetch = true;
    const refreshBtn = screen.getByRole("button", { name: "Refresh exploration" });
    fireEvent.click(refreshBtn);
    fireEvent.click(refreshBtn);

    expect(await screen.findByText("Refreshing…")).toBeTruthy();
    expect(apiGet.mock.calls.length).toBe(callsBefore + 1);
    expect(screen.queryByText("Add a metric to see results")).toBeNull();
    expect(screen.getAllByText("Gross sales").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Total orders").length).toBeGreaterThan(0);
    expect(screen.getByText("by Product title")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Date range" }).textContent).toContain("Last 7 days");
    expect(screen.getByRole("button", { name: "Returning customers only" }).className).toContain(
      "bg-ink"
    );

    // Finish deferred refresh with updated value
    const updated = salesByProductResponse();
    updated.data.rows[0].gross_sales = "999.00";
    updated.data.totals.gross_sales = "1323.80";
    deferredRefresh(updated);

    await waitFor(() => {
      expect(screen.getByRole("table").textContent).toContain("₹999.00");
      expect(screen.getByRole("table").textContent).toContain("₹1,323.80");
    });

    // Switch to Last 90 days & Cohorts mode, then Refresh preserves Cohorts mode and range
    fireEvent.click(screen.getByRole("button", { name: "Date range" }));
    fireEvent.click(screen.getByRole("button", { name: "Last 90 days" }));
    fireEvent.click(screen.getByRole("button", { name: "Cohorts" }));

    await waitFor(() => {
      expect(apiGet).toHaveBeenLastCalledWith(
        "/api/v1/reports/new-vs-returning-customers-over-time/?from=2026-09-03&to=2026-12-01&compare=none"
      );
      expect(screen.getByRole("table").textContent).toContain("25%");
    });

    const cohortCalls = apiGet.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Refresh exploration" }));
    await waitFor(() => {
      expect(apiGet.mock.calls.length).toBeGreaterThan(cohortCalls);
    });
    expect(screen.getByRole("button", { name: "Date range" }).textContent).toContain(
      "Last 90 days"
    );
    expect(screen.getByRole("button", { name: "Cohorts" }).className).toContain("font-semibold");
    expect(screen.getAllByText("Returning customer rate").length).toBeGreaterThan(0);
  }, 15000);

  it("handles API failure during refresh without losing configuration and retries cleanly", async () => {
    apiGet
      .mockResolvedValueOnce(salesOverTimeResponse())
      .mockResolvedValueOnce({ ok: false, error: "Temporary timeout" })
      .mockResolvedValueOnce(salesOverTimeResponse())
      .mockResolvedValueOnce({
        ok: true,
        data: {
          id: "total-sales-over-time",
          currency_code: "INR",
          timezone: "Asia/Kolkata",
          interval: "day",
          columns: [
            { key: "date", label: "Date", type: "date" },
            { key: "gross_sales", label: "Gross sales", type: "money" },
          ],
          rows: [],
          totals: {},
          row_count: 0,
        },
      });

    render(
      <MemoryRouter>
        <AdminReportExploration />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /Metrics/i }));
    fireEvent.click(screen.getByRole("button", { name: "Gross sales" }));
    await waitFor(() => expect(screen.getByRole("table").textContent).toContain("₹850.00"));

    // Refresh fails -> error alert & Retry shown, configuration still selected
    fireEvent.click(screen.getByRole("button", { name: "Refresh exploration" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Temporary timeout");
    expect(screen.getByRole("button", { name: "Gross sales" }).className).toContain("bg-ink");
    expect(screen.getByRole("button", { name: "Date range" }).textContent).toContain(
      "Last 30 days"
    );

    // Retry restores report table
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByRole("table").textContent).toContain("₹850.00"));

    // Refresh with empty rows shows empty-data message while keeping Gross sales selected
    fireEvent.click(screen.getByRole("button", { name: "Refresh exploration" }));
    expect(await screen.findByText("No records found for this date range")).toBeTruthy();
    expect(screen.getAllByText("Gross sales").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Gross sales" }).className).toContain("bg-ink");
  });

  it("persists configuration in URL across browser page reload and clears on Discard exploration", async () => {
    apiGet.mockResolvedValue(salesByProductResponse());
    let currentUrl = "/admin/online-store/reports/new";
    function LocationSpy() {
      const loc = useLocation();
      currentUrl = `${loc.pathname}${loc.search}`;
      return null;
    }

    const view = render(
      <MemoryRouter initialEntries={[currentUrl]}>
        <LocationSpy />
        <AdminReportExploration />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Date range" }));
    fireEvent.click(screen.getByRole("button", { name: "Last 7 days" }));
    fireEvent.click(screen.getByRole("button", { name: /Metrics/i }));
    fireEvent.click(screen.getByRole("button", { name: "Gross sales" }));
    fireEvent.click(screen.getByRole("button", { name: /Dimensions/i }));
    fireEvent.click(screen.getByRole("button", { name: "Product title" }));
    fireEvent.click(screen.getByRole("button", { name: /Filters/i }));
    fireEvent.click(screen.getByRole("button", { name: "Returning customers only" }));

    await waitFor(() => {
      expect(screen.getByRole("table").textContent).toContain("Silk Scarf");
      expect(currentUrl).toContain("range=Last+7+days");
      expect(currentUrl).toContain("metric=Gross+sales");
      expect(currentUrl).toContain("dim=Product+title");
    });

    // Simulate browser page refresh at the updated URL
    view.unmount();
    render(
      <MemoryRouter initialEntries={[currentUrl]}>
        <LocationSpy />
        <AdminReportExploration />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("table").textContent).toContain("Silk Scarf");
    });
    expect(screen.queryByText("Add a metric to see results")).toBeNull();
    expect(screen.getByRole("button", { name: "Date range" }).textContent).toContain("Last 7 days");
    expect(screen.getAllByText("Gross sales").length).toBeGreaterThan(0);
    expect(screen.getByText("by Product title")).toBeTruthy();

    // Explicit Discard exploration clears configuration
    fireEvent.click(screen.getByTitle("More options"));
    fireEvent.click(screen.getByRole("button", { name: "Discard exploration" }));
    expect(screen.getByText("Add a metric to see results")).toBeTruthy();
  });
});
