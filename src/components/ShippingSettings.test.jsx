import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import ShippingSettings from "@/components/ShippingSettings";

let mockCanManage = true;

vi.mock("@/lib/auth", () => ({
  getStoreId: () => "store-1",
  useCan: () => mockCanManage,
}));

vi.mock("@/lib/api", () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}));

import { apiDelete, apiGet, apiPost } from "@/lib/api";

afterEach(() => {
  mockCanManage = true;
  cleanup();
  vi.clearAllMocks();
});

const ok = (data) => Promise.resolve({ ok: true, data });

function mockInitialGet({ zones = [], rates = [] } = {}) {
  apiGet.mockImplementation((path) => {
    if (path === "/api/v1/inventory/locations/") return ok([]);
    if (path === "/api/v1/delivery/gateways/") return ok([]);
    if (path === "/api/v1/delivery/zones/") return ok(zones);
    if (path === "/api/v1/delivery/rates/") return ok(rates);
    if (path === "/api/v1/delivery/providers/") return ok([]);
    if (path === "/api/v1/stores/store-1/") {
      return ok({ weightUnit: "kg", shippingFlatRate: "0.00", freeShippingThreshold: null });
    }
    return ok([]);
  });
}

describe("ShippingSettings", () => {
  it("displays shipping zones and zone-scoped weight rates", async () => {
    mockInitialGet({
      zones: [
        {
          id: "z-uk",
          name: "UK Zone",
          locations: [{ id: "l1", country: "United Kingdom", region: "" }],
        },
      ],
      rates: [
        {
          id: "r1",
          name: "UK Light",
          zone: "z-uk",
          country: "",
          min_weight: "0.000",
          max_weight: "1.000",
          price: "4.00",
        },
        {
          id: "r2",
          name: "UK Standard",
          zone: "z-uk",
          country: "",
          min_weight: "1.000",
          max_weight: "5.000",
          price: "8.00",
        },
      ],
    });

    render(
      <MemoryRouter>
        <ShippingSettings />
      </MemoryRouter>
    );

    expect(await screen.findByText("UK Zone")).toBeTruthy();
    expect(screen.getByText("United Kingdom")).toBeTruthy();
    expect(screen.getByText(/Zone: UK Zone · UK Light/)).toBeTruthy();
    expect(screen.getByText(/0 to under 1 kg · 4\.00/)).toBeTruthy();
    expect(screen.getByText(/Zone: UK Zone · UK Standard/)).toBeTruthy();
    expect(screen.getByText(/1 to under 5 kg · 8\.00/)).toBeTruthy();
  });

  it("creates a UK shipping zone and attaches a weight rate to that zone", async () => {
    const zones = [];
    const rates = [];
    apiGet.mockImplementation((path) => {
      if (path === "/api/v1/delivery/zones/") return ok([...zones]);
      if (path === "/api/v1/delivery/rates/") return ok([...rates]);
      if (path === "/api/v1/stores/store-1/") {
        return ok({ weightUnit: "kg", shippingFlatRate: "0.00", freeShippingThreshold: null });
      }
      return ok([]);
    });

    apiPost.mockImplementation((path, body) => {
      if (path === "/api/v1/delivery/zones/") {
        const created = { id: "z-uk", ...body };
        zones.push(created);
        return ok(created);
      }
      if (path === "/api/v1/delivery/rates/") {
        const created = { id: "r-uk", ...body };
        rates.push(created);
        return ok(created);
      }
      return ok({});
    });

    render(
      <MemoryRouter>
        <ShippingSettings />
      </MemoryRouter>
    );

    await screen.findByText("No shipping zones configured yet.");

    fireEvent.change(screen.getByLabelText("Zone name"), { target: { value: "UK Zone" } });
    fireEvent.change(screen.getByLabelText("Destination country 1"), { target: { value: "UK" } });
    fireEvent.click(screen.getByRole("button", { name: "Create zone" }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith("/api/v1/delivery/zones/", {
        name: "UK Zone",
        locations: [{ country: "UK", region: "" }],
      })
    );

    const zoneSelect = await screen.findByLabelText("Shipping zone");
    await waitFor(() => expect(screen.getByRole("option", { name: "Zone: UK Zone" })).toBeTruthy());

    fireEvent.change(screen.getByLabelText("Rate name"), { target: { value: "Heavy Parcel" } });
    fireEvent.change(zoneSelect, { target: { value: "z-uk" } });
    fireEvent.change(screen.getByLabelText("Minimum weight"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Maximum weight"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Price"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "Add rate" }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith("/api/v1/delivery/rates/", {
        name: "Heavy Parcel",
        zone: "z-uk",
        country: "",
        min_weight: "1",
        max_weight: "5",
        price: "8",
      })
    );
  });

  it("removes a shipping zone when confirmed and hides mutations without permission", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mockInitialGet({
      zones: [
        { id: "z-uk", name: "UK Zone", locations: [{ id: "l1", country: "UK", region: "" }] },
      ],
      rates: [],
    });
    apiDelete.mockResolvedValue({ ok: true });

    const { rerender } = render(
      <MemoryRouter>
        <ShippingSettings />
      </MemoryRouter>
    );

    const removeButtons = await screen.findAllByRole("button", { name: "Remove" });
    fireEvent.click(removeButtons[0]);

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith("/api/v1/delivery/zones/z-uk/"));

    mockCanManage = false;
    rerender(
      <MemoryRouter>
        <ShippingSettings />
      </MemoryRouter>
    );
    expect(screen.queryByRole("button", { name: "Create zone" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add rate" })).toBeNull();
  });
});
