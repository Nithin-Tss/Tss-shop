import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminProductDetails from "@/pages/AdminProductDetails";
import { apiDelete, apiGet, apiPatch } from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    apiGet: vi.fn(),
    apiDelete: vi.fn(),
    apiPatch: vi.fn(),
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
          permissions: [
            "products.view",
            "products.manage",
            "products.delete",
            "inventory.view",
            "inventory.manage",
          ],
        },
      ],
      storeId: "store-1",
    })
  );
  window.localStorage.setItem("tss-store-id", "store-1");
}

function setupProductGetMock() {
  apiGet.mockImplementation((path) => {
    if (path.startsWith("/api/v1/stores/")) {
      return Promise.resolve({ ok: true, data: { currency: "INR", fieldLabels: {} } });
    }
    if (path === "/api/v1/inventory/locations/") {
      return Promise.resolve({ ok: true, data: [{ id: "loc-1", name: "Main warehouse" }] });
    }
    if (path === "/api/v1/catalog/products/prod-mango/") {
      return Promise.resolve({
        ok: true,
        data: {
          id: "prod-mango",
          title: "mango",
          status: "active",
          description: "",
          images: [],
          options: [],
          variants: [
            { id: "var-1", sku: "MANGO-1", price: "198.00", compare_at_price: "", weight: "0" },
          ],
          collections: [],
          tags: [],
          sales_channels: [],
        },
      });
    }
    if (path.startsWith("/api/v1/inventory/items/")) {
      return Promise.resolve({
        ok: true,
        data: [
          {
            id: "inv-1",
            variant: "var-1",
            location: "loc-1",
            location_name: "Main warehouse",
            available: 5,
          },
        ],
      });
    }
    return Promise.resolve({ ok: true, data: [] });
  });
}

function renderEditMango() {
  return render(
    <MemoryRouter initialEntries={["/admin/online-store/products/prod-mango"]}>
      <Routes>
        <Route path="/admin/online-store/products/:productId" element={<AdminProductDetails />} />
        <Route path="/admin/online-store/products" element={<div>Products List Page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("BUG-052 AdminAddProduct single-product delete with stock confirmation", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setSession();
    apiGet.mockReset();
    apiDelete.mockReset();
    setupProductGetMock();
    Element.prototype.scrollTo = vi.fn();
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("deletes product directly when no stock confirmation is required", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    apiDelete.mockResolvedValueOnce({ ok: true });

    renderEditMango();
    const deleteBtn = await screen.findByRole("button", { name: "Delete" });
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(screen.getByText("Products List Page")).toBeTruthy();
    });
    expect(apiDelete).toHaveBeenCalledTimes(1);
    expect(apiDelete).toHaveBeenCalledWith("/api/v1/catalog/products/prod-mango/");
  });

  it("prompts for stock confirmation, cancels when declined, and retries with confirm_stock=true when confirmed", async () => {
    const confirmMock = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(true);

    apiDelete
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        data: {
          confirm_stock: [
            "1 selected product has stock on hand. Deleting them also permanently removes their stock levels and history.",
          ],
        },
        error:
          "1 selected product has stock on hand. Deleting them also permanently removes their stock levels and history.",
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        data: {
          confirm_stock: [
            "1 selected product has stock on hand. Deleting them also permanently removes their stock levels and history.",
          ],
        },
        error:
          "1 selected product has stock on hand. Deleting them also permanently removes their stock levels and history.",
      })
      .mockResolvedValueOnce({ ok: true });

    renderEditMango();
    const deleteBtn = await screen.findByRole("button", { name: "Delete" });

    // First attempt: user declines stock confirmation -> stays on page, no ?confirm_stock=true call
    fireEvent.click(deleteBtn);
    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(2));
    expect(confirmMock.mock.calls[1][0]).toContain("stock levels and history");
    expect(apiDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Products List Page")).toBeNull();

    // Second attempt: user confirms -> retries with ?confirm_stock=true and navigates
    fireEvent.click(deleteBtn);
    await waitFor(() => {
      expect(screen.getByText("Products List Page")).toBeTruthy();
    });
    expect(apiDelete).toHaveBeenNthCalledWith(2, "/api/v1/catalog/products/prod-mango/");
    expect(apiDelete).toHaveBeenNthCalledWith(
      3,
      "/api/v1/catalog/products/prod-mango/?confirm_stock=true"
    );
  });

  it("displays backend error when product is blocked by an order", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    apiDelete.mockResolvedValueOnce({
      ok: false,
      status: 400,
      data: ["This product is used by orders or inventory. Set it to Draft instead."],
      error: "This product is used by orders or inventory. Set it to Draft instead.",
    });

    renderEditMango();
    const deleteBtn = await screen.findByRole("button", { name: "Delete" });
    fireEvent.click(deleteBtn);

    expect(
      await screen.findByText(
        "This product is used by orders or inventory. Set it to Draft instead."
      )
    ).toBeTruthy();
    expect(apiDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Products List Page")).toBeNull();
  });
});

describe("BUG-116 AdminAddProduct Internal Costs persistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setSession();
    apiGet.mockReset();
    apiPatch.mockReset();
    Element.prototype.scrollTo = vi.fn();
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("saves Cost per item, calculates Profit and Margin, and persists on reload", async () => {
    let savedCost = "";
    apiGet.mockImplementation((path) => {
      if (path.startsWith("/api/v1/stores/")) {
        return Promise.resolve({ ok: true, data: { currency: "INR", fieldLabels: {} } });
      }
      if (path === "/api/v1/inventory/locations/") {
        return Promise.resolve({ ok: true, data: [{ id: "loc-1", name: "Main warehouse" }] });
      }
      if (path === "/api/v1/catalog/products/prod-mango/") {
        return Promise.resolve({
          ok: true,
          data: {
            id: "prod-mango",
            title: "mango",
            status: "active",
            is_taxable: true,
            description: "",
            images: [],
            options: [],
            variants: [
              {
                id: "var-1",
                sku: "MANGO-1",
                price: "200.00",
                compare_at_price: "",
                cost_per_item: savedCost,
                weight: "0",
              },
            ],
            collections: [],
            tags: [],
            sales_channels: [],
          },
        });
      }
      if (path.startsWith("/api/v1/inventory/items/")) {
        return Promise.resolve({ ok: true, data: [] });
      }
      return Promise.resolve({ ok: true, data: [] });
    });

    apiPatch.mockImplementation((path, body) => {
      if (path === "/api/v1/catalog/variants/var-1/") {
        savedCost = body.cost_per_item === null ? "" : "100.00";
        return Promise.resolve({
          ok: true,
          data: { id: "var-1", sku: "MANGO-1", price: "200.00", cost_per_item: savedCost },
        });
      }
      if (path === "/api/v1/catalog/products/prod-mango/") {
        return Promise.resolve({
          ok: true,
          data: {
            id: "prod-mango",
            title: "mango",
            status: "active",
            is_taxable: true,
            description: "",
            images: [],
            options: [],
            variants: [
              {
                id: "var-1",
                sku: "MANGO-1",
                price: "200.00",
                compare_at_price: "",
                cost_per_item: savedCost,
                weight: "0",
              },
            ],
            collections: [],
            tags: [],
            sales_channels: [],
          },
        });
      }
      return Promise.resolve({ ok: true, data: {} });
    });

    const firstRender = renderEditMango();
    const costLabel = await screen.findByText("Cost per item");
    const costInput = costLabel.closest("label").querySelector("input");
    expect(costInput.value).toBe("");

    fireEvent.change(costInput, { target: { value: "100" } });
    expect(screen.getByLabelText("Profit").value).toBe("100.00");
    expect(screen.getByLabelText("Margin").value).toBe("50.00%");

    const saveBtn = screen.getByRole("button", { name: "Save changes" });
    expect(saveBtn.disabled).toBe(false);
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(apiPatch).toHaveBeenCalledWith("/api/v1/catalog/variants/var-1/", {
        sku: "MANGO-1",
        price: "200.00",
        compare_at_price: null,
        cost_per_item: "100",
        weight: "0",
      });
    });
    expect(await screen.findByText("Changes saved.")).toBeTruthy();

    // Simulate page refresh / reopening the product
    firstRender.unmount();
    renderEditMango();

    const reloadedCostLabel = await screen.findByText("Cost per item");
    const reloadedCost = reloadedCostLabel.closest("label").querySelector("input");
    expect(reloadedCost.value).toBe("100.00");
    expect(screen.getByLabelText("Profit").value).toBe("100.00");
    expect(screen.getByLabelText("Margin").value).toBe("50.00%");
  });
});
