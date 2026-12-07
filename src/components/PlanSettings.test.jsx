import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import * as api from "@/lib/api";
import { setActiveStore, signIn, signOut } from "@/lib/auth";
import PlanSettings from "@/components/PlanSettings";
import AdminSettings from "@/pages/AdminSettings";

vi.mock("@/components/AdminSidebar", () => ({
  default: () => null,
  AdminHeader: () => null,
  PageIcon: () => null,
}));

const STORE_1 = {
  storeId: "11111111-1111-1111-1111-111111111111",
  storeName: "Alpha Store",
  storeSlug: "alpha-store",
  domain: null,
  verifiedDomain: null,
  storefrontUrl: "http://localhost:8000/s/alpha-store/",
  status: "active",
  role: "owner",
  roles: [],
  permissions: [
    "products.view",
    "members.view",
    "inventory.view",
    "themes.view",
    "orders.view",
    "settings.manage",
  ],
};

const STORE_2 = {
  ...STORE_1,
  storeId: "22222222-2222-2222-2222-222222222222",
  storeName: "Beta Store",
  storeSlug: "beta-store",
  storefrontUrl: "http://localhost:8000/s/beta-store/",
  permissions: ["themes.view"],
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  signIn({
    access: "jwt-token",
    user: { id: "u1", email: "owner@example.com", firstName: "Owner", lastName: "One" },
    stores: [STORE_1, STORE_2],
  });
  setActiveStore(STORE_1.storeId);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  signOut();
});

function mockUsageEndpoints() {
  return vi.spyOn(api, "apiGet").mockImplementation(async (path) => {
    const activeId = JSON.parse(localStorage.getItem("store_session"))?.storeId;
    if (path.startsWith("/api/v1/stores/")) {
      return { ok: true, data: activeId === STORE_2.storeId ? STORE_2 : STORE_1 };
    }
    if (path.startsWith("/api/v1/catalog/products/")) {
      return { ok: true, data: { total: 42, count: 42, results: [{ id: "p1" }] } };
    }
    if (path === "/api/v1/members/") {
      return { ok: true, data: [{ membershipId: 1 }, { membershipId: 2 }, { membershipId: 3 }] };
    }
    if (path === "/api/v1/inventory/locations/") {
      return {
        ok: true,
        data: [
          { id: 1, name: "HQ" },
          { id: 2, name: "Warehouse" },
        ],
      };
    }
    if (path === "/api/v1/themes/library/") {
      return { ok: true, data: { themes: [{ id: "t1" }], max: 20 } };
    }
    if (path === "/api/v1/orders/") {
      return { ok: true, data: { count: 15, results: [] } };
    }
    return { ok: false, error: "Not found" };
  });
}

describe("Settings -> Plan navigation", () => {
  it("opens Plan settings inside AdminSettings and replaces the placeholder", async () => {
    mockUsageEndpoints();
    render(
      <MemoryRouter initialEntries={["/admin/settings"]}>
        <AdminSettings />
      </MemoryRouter>
    );

    const planButtons = await screen.findAllByRole("button", { name: "Plan" });
    fireEvent.click(planButtons[0]);

    expect(await screen.findByRole("heading", { name: "Current plan" })).toBeTruthy();
    expect(screen.queryByText(/The Plan settings page is not implemented yet/i)).toBeNull();
  });
});

describe("PlanSettings UI & interactions", () => {
  it("renders demo current plan info, live usage counts, and clear placeholder disclaimers", async () => {
    mockUsageEndpoints();
    render(<PlanSettings />);

    expect(
      screen.getByText(/Subscription & billing endpoints are not connected yet/i)
    ).toBeTruthy();
    expect(screen.getByTestId("current-plan-name").textContent).toContain("Starter");
    expect(screen.getByTestId("current-plan-name").textContent).toContain("Demo");

    await waitFor(() => {
      expect(screen.getByTestId("usage-card-products").textContent).toContain("42 / 500");
      expect(screen.getByTestId("usage-card-staff").textContent).toContain("3 / 10");
      expect(screen.getByTestId("usage-card-locations").textContent).toContain("2 / 5");
      expect(screen.getByTestId("usage-card-themes").textContent).toContain("1 / 20");
      expect(screen.getByTestId("usage-card-orders").textContent).toContain("15 / 2,500");
    });

    expect(screen.getAllByRole("progressbar")).toHaveLength(5);
  });

  it("handles missing permissions / empty store selection cleanly without inventing counts", async () => {
    mockUsageEndpoints();
    render(<PlanSettings />);
    await waitFor(() => {
      expect(screen.getByTestId("usage-card-products").textContent).toContain("42 / 500");
    });

    // Switch to Store 2 where only themes.view is permitted
    setActiveStore(STORE_2.storeId);
    await waitFor(() => {
      expect(screen.getByTestId("usage-card-products").textContent).toContain(
        "No permission / 500"
      );
      expect(screen.getByTestId("usage-card-themes").textContent).toContain("1 / 20");
    });

    // Sign out -> empty store state
    signOut();
    expect(await screen.findByText(/Select a store to view resource usage/i)).toBeTruthy();
  });

  it("switches Monthly / Yearly selector and expands/collapses plan features", async () => {
    mockUsageEndpoints();
    render(<PlanSettings />);

    expect(screen.getByTestId("current-plan-cycle").textContent).toBe("Monthly");
    expect(screen.getByTestId("plan-card-starter").textContent).toContain("Billed monthly");

    fireEvent.click(screen.getByRole("button", { name: "Yearly" }));
    expect(screen.getByTestId("current-plan-cycle").textContent).toBe("Yearly");
    expect(screen.getByTestId("plan-card-starter").textContent).toContain(
      "Billed yearly (annual rate TBD)"
    );

    // Features start collapsed on Free and expanded on Starter
    expect(screen.queryByTestId("plan-features-free")).toBeNull();
    expect(screen.getByTestId("plan-features-starter")).toBeTruthy();

    const freeToggle = screen
      .getByTestId("plan-card-free")
      .querySelector('button[aria-expanded="false"]');
    fireEvent.click(freeToggle);
    expect(screen.getByTestId("plan-features-free")).toBeTruthy();

    fireEvent.click(
      screen.getByTestId("plan-card-free").querySelector('button[aria-expanded="true"]')
    );
    expect(screen.queryByTestId("plan-features-free")).toBeNull();
  });

  it("renders all 4 comparison cards and shows safe confirmation preview on Upgrade / Downgrade", async () => {
    const postSpy = vi.spyOn(api, "apiPost");
    const patchSpy = vi.spyOn(api, "apiPatch");
    mockUsageEndpoints();

    render(<PlanSettings />);

    for (const key of ["free", "starter", "professional", "enterprise"]) {
      expect(screen.getByTestId(`plan-card-${key}`)).toBeTruthy();
    }

    const currentBtn = screen.getByTestId("plan-card-starter").querySelector("button:disabled");
    expect(currentBtn.textContent).toBe("Current plan");

    // Click Upgrade on Professional
    const upgradeBtn = screen
      .getByTestId("plan-card-professional")
      .querySelector("button:not([aria-expanded])");
    fireEvent.click(upgradeBtn);

    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Upgrade to Professional?")).toBeTruthy();
    expect(screen.getByText(/not connected to a backend yet/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Acknowledge preview" }));
    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      "Subscription upgrade to Professional (monthly) is not connected to a backend billing service yet. Your store's plan has not changed."
    );

    // Click Downgrade on Free
    const downgradeBtn = screen
      .getByTestId("plan-card-free")
      .querySelector("button:not([aria-expanded])");
    fireEvent.click(downgradeBtn);
    expect(await screen.findByText("Downgrade to Free?")).toBeTruthy();

    expect(postSpy).not.toHaveBeenCalled();
    expect(patchSpy).not.toHaveBeenCalled();
  });
});
