import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import OverviewPage from "@/pages/AdminOverview";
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

function makeOverview({
  sales = "1074.80",
  orders = 6,
  aov = "179.13",
  customers = 5,
  products = 33,
  timezone = "Asia/Kolkata",
} = {}) {
  return {
    ok: true,
    data: {
      days: 30,
      timezone,
      currency_code: "INR",
      totals: {
        sales,
        orders,
        average_order_value: aov,
        customers,
        products,
      },
      series: orders ? [{ date: "2026-11-30", sales, orders }] : [],
      activity: [],
    },
  };
}

describe("BUG-020 AdminOverview date selector & Average Order Value", () => {
  beforeEach(() => {
    if (!Element.prototype.scrollTo) {
      Element.prototype.scrollTo = vi.fn();
    }
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-01T08:00:00Z")); // 2026-12-01 13:30 IST
    setSession();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("defaults to Last 30 days and renders Total sales, Orders, Average order value, Customers, Products", async () => {
    apiGet.mockImplementation(async (path) => {
      if (path.startsWith("/api/v1/reports/overview/")) return makeOverview();
      return { ok: true, data: [] };
    });

    render(
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>
    );

    const selector = await screen.findByRole("button", { name: /Last 30 days/i });
    expect(selector).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("₹1,074.80")).toBeTruthy();
      expect(screen.getByText("6")).toBeTruthy();
      expect(screen.getByText("₹179.13")).toBeTruthy();
      expect(screen.getByText("5")).toBeTruthy();
      expect(screen.getByText("33")).toBeTruthy();
    });

    expect(apiGet).toHaveBeenCalledWith("/api/v1/reports/overview/?from=2026-11-02&to=2026-12-01");
  });

  it("updates Total Sales, Orders, and AOV when switching between Today, Last 7 days, Last 30 days, and Custom range", async () => {
    apiGet.mockImplementation(async (path) => {
      if (path === "/api/v1/reports/overview/?from=2026-12-01&to=2026-12-01") {
        return makeOverview({ sales: "250.00", orders: 2, aov: "125.00" });
      }
      if (path === "/api/v1/reports/overview/?from=2026-11-25&to=2026-12-01") {
        return makeOverview({ sales: "600.00", orders: 4, aov: "150.00" });
      }
      if (path === "/api/v1/reports/overview/?from=2026-11-05&to=2026-11-10") {
        return makeOverview({ sales: "0.00", orders: 0, aov: "0.00" });
      }
      if (path.startsWith("/api/v1/reports/overview/")) {
        return makeOverview();
      }
      return { ok: true, data: [] };
    });

    render(
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>
    );

    await screen.findByText("₹179.13");

    // 1. Select Today
    fireEvent.click(screen.getByRole("button", { name: /Last 30 days/i }));
    fireEvent.click(screen.getByRole("button", { name: "Today" }));

    await waitFor(() => {
      expect(screen.getByText("₹250.00")).toBeTruthy();
      expect(screen.getByText("2")).toBeTruthy();
      expect(screen.getByText("₹125.00")).toBeTruthy();
    });

    // 2. Select Last 7 days
    fireEvent.click(screen.getByRole("button", { name: /Today/i }));
    fireEvent.click(screen.getByRole("button", { name: "Last 7 days" }));

    await waitFor(() => {
      expect(screen.getByText("₹600.00")).toBeTruthy();
      expect(screen.getByText("4")).toBeTruthy();
      expect(screen.getByText("₹150.00")).toBeTruthy();
    });

    // 3. Select Custom range (5 Nov - 10 Nov 2026, zero orders)
    fireEvent.click(screen.getByRole("button", { name: /Last 7 days/i }));
    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));

    const fives = screen.getAllByRole("button", { name: "5" });
    const tens = screen.getAllByRole("button", { name: "10" });
    fireEvent.click(fives[0]);
    fireEvent.click(tens[0]);
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        "/api/v1/reports/overview/?from=2026-11-05&to=2026-11-10"
      );
      expect(screen.getAllByText("₹0.00").length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText("0")).toBeTruthy();
    });

    // 4. Switch back to Last 30 days
    fireEvent.click(screen.getByRole("button", { name: /Nov 5, 2026/i }));
    fireEvent.click(screen.getByRole("button", { name: "Last 30 days" }));

    await waitFor(() => {
      expect(screen.getByText("₹1,074.80")).toBeTruthy();
      expect(screen.getByText("₹179.13")).toBeTruthy();
    });
  });

  it("validates custom ranges longer than 400 days and disables Apply", async () => {
    apiGet.mockImplementation(async (path) => {
      if (path.startsWith("/api/v1/reports/overview/")) return makeOverview();
      return { ok: true, data: [] };
    });

    render(
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>
    );

    await screen.findByText("₹179.13");

    fireEvent.click(screen.getByRole("button", { name: /Last 30 days/i }));
    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));

    // Pick Nov 1, 2026 first, then navigate back 15 months and pick Aug 1, 2025 (> 400 days)
    fireEvent.click(screen.getAllByRole("button", { name: "1" })[0]);
    const prevBtn = screen.getByRole("button", { name: "Previous month" });
    for (let i = 0; i < 15; i += 1) {
      fireEvent.click(prevBtn);
    }
    fireEvent.click(screen.getAllByRole("button", { name: "1" })[0]);

    expect(screen.getByRole("alert").textContent).toContain("Pick a range of at most 400 days.");
    expect(screen.getByRole("button", { name: "Apply" }).disabled).toBe(true);
  });

  it("displays an error message when the overview API returns an error", async () => {
    apiGet.mockImplementation(async (path) => {
      if (path.startsWith("/api/v1/reports/overview/")) {
        return { ok: false, error: "Pick a range of at most 400 days.", data: null };
      }
      return { ok: true, data: [] };
    });

    render(
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>
    );

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Pick a range of at most 400 days.");
  });
});
