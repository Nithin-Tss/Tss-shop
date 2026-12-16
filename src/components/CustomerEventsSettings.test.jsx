import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import * as api from "@/lib/api";
import { setActiveStore, signIn, signOut } from "@/lib/auth";
import CustomerEventsSettings from "@/components/CustomerEventsSettings";

const STORE_1 = {
  storeId: "11111111-1111-1111-1111-111111111111",
  storeName: "Alpha Store",
  storeSlug: "alpha-store",
  cookieBanner: true,
  networkIntelligence: false,
  dataSharingOptOut: false,
  status: "active",
  role: "owner",
  roles: [],
  permissions: ["settings.manage", "reports.view", "webhooks.manage"],
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  signIn({
    access: "jwt-token",
    user: { id: "u1", email: "owner@example.com", firstName: "Owner", lastName: "One" },
    stores: [STORE_1],
  });
  setActiveStore(STORE_1.storeId);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  signOut();
});

function mockCustomerEventsApis({
  liveData = {
    visitors_now: 4,
    total_sessions: 42,
    total_orders: 3,
    refreshed_at: new Date().toISOString(),
  },
  endpoints = [{ id: "ep1", is_active: true, events: ["orders/create"] }],
  eventTypes = ["orders/create", "customers/create"],
} = {}) {
  return vi.spyOn(api, "apiGet").mockImplementation(async (path) => {
    if (path === `/api/v1/stores/${STORE_1.storeId}/`) {
      return STORE_1;
    }
    if (path === "/api/v1/reports/live/") {
      return liveData;
    }
    if (path === "/api/v1/webhooks/endpoints/") {
      return endpoints;
    }
    if (path === "/api/v1/webhooks/endpoints/events/") {
      return eventTypes;
    }
    return null;
  });
}

function renderCustomerEvents() {
  return render(
    <MemoryRouter>
      <CustomerEventsSettings onOpenSection={vi.fn()} />
    </MemoryRouter>
  );
}

describe("CustomerEventsSettings", () => {
  it("renders existing empty state when no active store is selected", () => {
    localStorage.clear();
    signOut();
    renderCustomerEvents();
    expect(screen.getByText("No active store selected")).toBeTruthy();
    expect(screen.queryByLabelText("Event tracking dashboard")).toBeNull();
  });

  it("renders dashboard KPIs using existing store/live data and clearly badged UI preview", async () => {
    mockCustomerEventsApis();
    renderCustomerEvents();

    const dashboard = await screen.findByLabelText("Event tracking dashboard");
    expect(within(dashboard).getByText("Total Events")).toBeTruthy();
    expect(within(dashboard).getByText("Active Integrations")).toBeTruthy();
    expect(within(dashboard).getByText("Events Today")).toBeTruthy();
    expect(within(dashboard).getByText("Failed Events")).toBeTruthy();
    expect(within(dashboard).getByText(/UI Preview metrics/i)).toBeTruthy();

    await waitFor(() => {
      expect(within(dashboard).getByText("Live sessions today: 42")).toBeTruthy();
    });
  });

  it("supports integration cards: configure, toggle, edit, and delete with confirmation", async () => {
    mockCustomerEventsApis();
    renderCustomerEvents();

    expect(await screen.findByRole("heading", { name: "Google Analytics 4" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Meta Pixel" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Google Tag Manager" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "TikTok Pixel" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Custom Tracking" })).toBeTruthy();

    // Toggle Google Analytics 4
    const ga4Switch = screen.getByRole("switch", { name: "Toggle Google Analytics 4" });
    expect(ga4Switch.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(ga4Switch);
    expect(ga4Switch.getAttribute("aria-checked")).toBe("true");

    // Edit Meta Pixel via Edit button
    fireEvent.click(screen.getByRole("button", { name: "Edit Meta Pixel" }));
    const dialog = screen.getByRole("dialog");
    const input = within(dialog).getByLabelText("Pixel ID");
    fireEvent.change(input, { target: { value: "9876543210" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save configuration" }));

    expect(screen.getByText("9876543210")).toBeTruthy();

    // Delete TikTok Pixel via ConfirmationModal
    fireEvent.click(screen.getByRole("button", { name: "Delete TikTok Pixel" }));
    const confirmDialog = screen.getByRole("dialog");
    expect(within(confirmDialog).getByText("Delete integration?")).toBeTruthy();
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "Delete integration" }));

    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "TikTok Pixel" })).toBeNull();
    });
  });

  it("supports event activity search, filters, pagination, and View Details drawer", async () => {
    mockCustomerEventsApis();
    renderCustomerEvents();

    expect(await screen.findByText("Customer event activity")).toBeTruthy();
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();

    // Pagination Next
    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    expect(screen.getByText("Page 2 of 3")).toBeTruthy();

    // Search filter
    const searchInput = screen.getByLabelText("Search customer events");
    fireEvent.change(searchInput, { target: { value: "evt_9f8a21c4" } });
    expect(screen.getByText("Showing 1–1 of 1 events")).toBeTruthy();
    expect(screen.getByText("Aarav Sharma")).toBeTruthy();

    // Open Event Details drawer
    fireEvent.click(screen.getByRole("button", { name: "View Details" }));
    const drawer = screen.getByRole("dialog");
    expect(within(drawer).getByText("Customer Information")).toBeTruthy();
    expect(within(drawer).getByText("Event Properties")).toBeTruthy();
    expect(within(drawer).getByText("aarav.sharma@example.com")).toBeTruthy();
    expect(within(drawer).getByText("ORD-10492")).toBeTruthy();

    // Close drawer
    fireEvent.click(within(drawer).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    // Status filter -> empty state -> Reset filters
    fireEvent.change(screen.getByLabelText("Filter by status"), { target: { value: "Failed" } });
    expect(screen.getByText("No matching customer events")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
  });
});
