import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminAddCustomer from "@/pages/AdminAddCustomer";
import { apiPost } from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    apiPost: vi.fn(),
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
          permissions: ["customers.view", "customers.manage"],
        },
      ],
      storeId: "store-1",
    })
  );
  window.localStorage.setItem("tss-store-id", "store-1");
}

function renderAddCustomer() {
  return render(
    <MemoryRouter initialEntries={["/admin/online-store/customers/new"]}>
      <Routes>
        <Route path="/admin/online-store/customers/new" element={<AdminAddCustomer />} />
        <Route path="/admin/online-store/customers" element={<div>Customers List Page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("BUG-051 AdminAddCustomer email and phone validation", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setSession();
    apiPost.mockReset();
    Element.prototype.scrollTo = vi.fn();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it("displays both email and phone errors and blocks submission for email 'abc' and phone 'abcdefgh'", () => {
    renderAddCustomer();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "abc" } });
    fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "abcdefgh" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Please enter a valid email address.")).toBeTruthy();
    expect(screen.getByText(/Please enter a valid phone number for Australia/i)).toBeTruthy();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it("displays email error and blocks submission for invalid email 'abc' with empty phone", () => {
    renderAddCustomer();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Please enter a valid email address.")).toBeTruthy();
    expect(screen.queryByText(/Please enter a valid phone number/i)).toBeNull();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it("displays phone error and blocks submission for valid email and invalid phone", () => {
    renderAddCustomer();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "abcdefgh" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.queryByText("Please enter a valid email address.")).toBeNull();
    expect(screen.getByText(/Please enter a valid phone number for Australia/i)).toBeTruthy();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it("clears both validation errors when corrected and allows valid submission", async () => {
    apiPost
      .mockResolvedValueOnce({
        ok: true,
        data: { id: "cust-1", first_name: "Asha", last_name: "" },
      })
      .mockResolvedValueOnce({ ok: true, data: { id: "addr-1" } });

    renderAddCustomer();

    const emailInput = screen.getByLabelText("Email");
    const phoneInput = screen.getByLabelText("Phone number");

    fireEvent.change(emailInput, { target: { value: "abc" } });
    fireEvent.change(phoneInput, { target: { value: "abcdefgh" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Please enter a valid email address.")).toBeTruthy();
    expect(screen.getByText(/Please enter a valid phone number for Australia/i)).toBeTruthy();

    fireEvent.change(emailInput, { target: { value: "asha@example.com" } });
    fireEvent.change(phoneInput, { target: { value: "412345678" } });

    expect(screen.queryByText("Please enter a valid email address.")).toBeNull();
    expect(screen.queryByText(/Please enter a valid phone number/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.getByText("Customers List Page")).toBeTruthy();
    });

    expect(apiPost).toHaveBeenNthCalledWith(
      1,
      "/api/v1/customers/",
      expect.objectContaining({ email: "asha@example.com" })
    );
    expect(apiPost).toHaveBeenNthCalledWith(
      2,
      "/api/v1/customers/addresses/",
      expect.objectContaining({ customer: "cust-1", phone: "+61 412 345 678" })
    );
  });

  it("preserves optional empty email behavior when valid name and phone are provided", async () => {
    apiPost
      .mockResolvedValueOnce({
        ok: true,
        data: { id: "cust-2", first_name: "Asha", last_name: "" },
      })
      .mockResolvedValueOnce({ ok: true, data: { id: "addr-2" } });

    const { container } = renderAddCustomer();
    const firstNameInput = container.querySelector("main input[type='text']");
    fireEvent.change(firstNameInput, { target: { value: "Asha" } });
    fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "412345678" } });

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.getByText("Customers List Page")).toBeTruthy();
    });

    expect(apiPost).toHaveBeenNthCalledWith(
      1,
      "/api/v1/customers/",
      expect.objectContaining({ first_name: "Asha", email: null })
    );
    expect(apiPost).toHaveBeenNthCalledWith(
      2,
      "/api/v1/customers/addresses/",
      expect.objectContaining({ customer: "cust-2", phone: "+61 412 345 678" })
    );
  });
});
