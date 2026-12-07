import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import * as api from "@/lib/api";
import { setActiveStore, signIn, signOut } from "@/lib/auth";
import BillingSettings from "@/components/BillingSettings";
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
  contactEmail: "alpha@example.com",
  phone: "+91 9876543210",
  address: "100 MG Road",
  currency: "INR",
  baseCurrency: "INR",
  backupRegion: "India",
  status: "active",
  role: "owner",
  roles: [],
  permissions: ["settings.manage", "billing.manage", "themes.view"],
};

const STORE_2 = {
  storeId: "22222222-2222-2222-2222-222222222222",
  storeName: "Beta Store",
  storeSlug: "beta-store",
  contactEmail: "beta@example.com",
  phone: "+61 400000000",
  address: "55 Collins St",
  currency: "AUD",
  baseCurrency: "AUD",
  backupRegion: "Australia",
  status: "active",
  role: "owner",
  roles: [],
  permissions: ["settings.manage", "billing.manage", "themes.view"],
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

function mockStoreGet() {
  return vi.spyOn(api, "apiGet").mockImplementation(async (path) => {
    if (path === `/api/v1/stores/${STORE_1.storeId}/`) {
      return { ok: true, data: STORE_1 };
    }
    if (path === `/api/v1/stores/${STORE_2.storeId}/`) {
      return { ok: true, data: STORE_2 };
    }
    return { ok: false, error: "Not found" };
  });
}

describe("Settings -> Billing navigation", () => {
  it("opens Billing settings inside AdminSettings, removes placeholder, and navigates to Plan Settings", async () => {
    mockStoreGet();
    render(
      <MemoryRouter initialEntries={["/admin/settings"]}>
        <AdminSettings />
      </MemoryRouter>
    );

    const billingButtons = await screen.findAllByRole("button", { name: "Billing" });
    fireEvent.click(billingButtons[0]);

    expect(await screen.findByRole("heading", { name: "Billing overview" })).toBeTruthy();
    expect(screen.queryByText(/The Billing settings page is not implemented yet/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "View Plan Settings" }));
    expect(await screen.findByRole("heading", { name: "Current plan" })).toBeTruthy();
  });
});

describe("BillingSettings UI, forms & states", () => {
  it("displays active store currency, unavailable billing states, and switches cleanly across stores", async () => {
    mockStoreGet();
    render(
      <MemoryRouter>
        <BillingSettings />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId("billing-currency").textContent).toBe("INR");
    });
    expect(screen.getByTestId("billing-status").textContent).toBe("Not available");
    expect(screen.getByTestId("billing-cycle").textContent).toBe("Not configured");
    expect(screen.getByTestId("billing-next-date").textContent).toBe("Not available");
    expect(screen.getByTestId("billing-amount").textContent).toBe("Not available");
    expect(screen.getByLabelText("Business / company name").value).toBe("Alpha Store");
    expect(screen.getByLabelText("Billing email").value).toBe("alpha@example.com");
    expect(screen.getByTestId("payment-methods-empty")).toBeTruthy();
    expect(screen.getByTestId("billing-history-empty")).toBeTruthy();

    // Switch to Store 2
    setActiveStore(STORE_2.storeId);
    await waitFor(() => {
      expect(screen.getByTestId("billing-currency").textContent).toBe("AUD");
      expect(screen.getByLabelText("Business / company name").value).toBe("Beta Store");
      expect(screen.getByLabelText("Billing email").value).toBe("beta@example.com");
    });
  });

  it("handles Billing Information input, validation, reset, and frontend-only submit", async () => {
    const postSpy = vi.spyOn(api, "apiPost");
    const patchSpy = vi.spyOn(api, "apiPatch");
    mockStoreGet();

    render(
      <MemoryRouter>
        <BillingSettings />
      </MemoryRouter>
    );

    const nameInput = await screen.findByLabelText("Business / company name");
    await waitFor(() => expect(nameInput.value).toBe("Alpha Store"));

    fireEvent.change(nameInput, { target: { value: "Alpha Retail Pvt Ltd" } });
    fireEvent.change(screen.getByLabelText("Billing email"), {
      target: { value: "invalid-email" },
    });
    fireEvent.change(screen.getByLabelText("City"), { target: { value: "Bengaluru" } });
    fireEvent.change(screen.getByLabelText("GSTIN / Tax ID (optional)"), {
      target: { value: "29ABCDE1234F1Z5" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Update billing information" }));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Enter a valid billing email address."
    );

    fireEvent.change(screen.getByLabelText("Billing email"), {
      target: { value: "accounts@alpha.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update billing information" }));

    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      "Billing profile saving is frontend-only right now. Connecting a backend billing API is required before billing address and tax ID changes are saved permanently."
    );

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByLabelText("Business / company name").value).toBe("Alpha Store");
    expect(screen.getByLabelText("City").value).toBe("");

    expect(postSpy).not.toHaveBeenCalled();
    expect(patchSpy).not.toHaveBeenCalled();
  });

  it("does not perform unsupported payment operations and renders no card number/CVV inputs", async () => {
    const postSpy = vi.spyOn(api, "apiPost");
    mockStoreGet();

    const { container } = render(
      <MemoryRouter>
        <BillingSettings />
      </MemoryRouter>
    );

    await screen.findByTestId("payment-methods-empty");
    expect(screen.getByRole("button", { name: "Remove payment method" }).disabled).toBe(true);
    expect(container.querySelector('input[name*="cvv"], input[name*="card"]')).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Add payment method" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/connected billing backend and tokenized payment setup/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(postSpy).not.toHaveBeenCalled();
  });

  it("displays billing history error with retry and enables invoice download only for valid URLs", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const getSpy = vi.spyOn(api, "apiGet").mockResolvedValueOnce({
      ok: false,
      error: "Server unavailable",
    });

    const { rerender } = render(
      <MemoryRouter>
        <BillingSettings />
      </MemoryRouter>
    );

    expect((await screen.findByRole("alert")).textContent).toContain("Server unavailable");
    getSpy.mockResolvedValue({ ok: true, data: STORE_1 });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("billing-history-empty")).toBeTruthy();

    rerender(
      <MemoryRouter>
        <BillingSettings
          invoices={[
            {
              id: "inv-1",
              number: "INV-1001",
              date: "2026-12-01",
              description: "Starter Plan",
              amount: "INR 999.00",
              status: "paid",
              invoiceUrl: "https://invoices.example.com/inv-1001.pdf",
            },
            {
              id: "inv-2",
              number: "INV-1002",
              date: "2026-12-02",
              description: "Starter Plan",
              amount: "INR 999.00",
              status: "pending",
              invoiceUrl: "javascript:alert(1)",
            },
          ]}
        />
      </MemoryRouter>
    );

    const downloadButtons = screen.getAllByRole("button", { name: "Download" });
    expect(downloadButtons).toHaveLength(1);
    expect(screen.getByText("INV-1002").closest("tr").textContent).toContain("Unavailable");

    fireEvent.click(downloadButtons[0]);
    expect(openSpy).toHaveBeenCalledWith(
      "https://invoices.example.com/inv-1001.pdf",
      "_blank",
      "noopener,noreferrer"
    );
  });
});
