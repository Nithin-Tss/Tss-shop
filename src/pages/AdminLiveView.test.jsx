import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminLiveView from "@/pages/AdminLiveView";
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

function makeLivePayload({
  visitorsNow = 0,
  totalSessions = 0,
  activeCarts = 0,
  checkingOut = 0,
  purchased = 0,
  totalSales = "0.00",
  totalOrders = 0,
} = {}) {
  return {
    ok: true,
    data: {
      timezone: "Asia/Kolkata",
      currency_code: "INR",
      since: "2026-12-01T00:00:00+05:30",
      visitors_now: visitorsNow,
      total_sales: totalSales,
      total_sessions: totalSessions,
      total_orders: totalOrders,
      top_locations: visitorsNow ? [{ country: "IN", sessions: totalSessions }] : [],
      top_products: [],
      customers: { first_time: 0, returning: 0 },
      behaviour: {
        active_carts: activeCarts,
        checking_out: checkingOut,
        purchased,
      },
      refreshed_at: "2026-12-01T09:00:00Z",
    },
  };
}

describe("BUG-021 AdminLiveView real-time visitor & cart polling", () => {
  beforeEach(() => {
    if (!Element.prototype.scrollTo) {
      Element.prototype.scrollTo = vi.fn();
    }
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setSession();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders visitor, session, and active cart counts and auto-updates via polling", async () => {
    let call = 0;
    apiGet.mockImplementation(async (path) => {
      if (path === "/api/v1/reports/live/") {
        call += 1;
        if (call === 1) {
          return makeLivePayload({ visitorsNow: 1, totalSessions: 1, activeCarts: 0 });
        }
        return makeLivePayload({ visitorsNow: 2, totalSessions: 3, activeCarts: 1 });
      }
      return { ok: true, data: {} };
    });

    render(
      <MemoryRouter>
        <AdminLiveView />
      </MemoryRouter>
    );

    await waitFor(() => {
      const visitorsCard = screen.getByText("Visitors right now").closest("div");
      expect(visitorsCard.textContent).toContain("1");
      const sessionsCard = screen.getByText("Total sessions").closest("div");
      expect(sessionsCard.textContent).toContain("1");
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });

    await waitFor(() => {
      expect(screen.getByText("Visitors right now").closest("div").textContent).toContain("2");
      expect(screen.getByText("Total sessions").closest("div").textContent).toContain("3");
      expect(screen.getByText("Active carts").closest("div").textContent).toContain("1");
    });
  });
});
