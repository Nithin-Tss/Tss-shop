import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import App from "@/App";
import { signIn, signOut } from "@/lib/auth";

// Mock Monaco Editor so it doesn't try to load workers in JSDOM
vi.mock("@monaco-editor/react", () => ({
  default: () => <div data-testid="monaco-editor">Monaco Editor Mock</div>,
  loader: { config: vi.fn() },
}));

// CodeEditor preloads this as soon as its module loads, racing test teardown with a
// real monaco-editor import (workers, language registration) if left unmocked.
vi.mock("@/lib/monacoSetup", () => ({}));

// App's effect loads feature flags over the network on every signed-in render; with the fake
// token here that 401s against the real API and signs the user back out mid-test.
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, apiGet: vi.fn(async () => ({ ok: false, error: "", data: null })) };
});

// CodeWorkbench (behind /admin/online-store/code) loads the theme's files over the network;
// without this, the request 401s against the fake token and signs the user back out.
<<<<<<< HEAD
vi.mock("@/lib/themeApi", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listThemeFiles: vi.fn(async () => ({
      files: [],
      store: "store-123",
      storefrontUrl: "https://example.com",
      theme: null,
    })),
    getSyncedSections: vi.fn(async () => ({})),
    getThemeLibrary: vi.fn(async () => ({ themes: [], presets: [], max: 5 })),
    publishTheme: vi.fn(async () => ({})),
    getSectionHistory: vi.fn(),
    deleteThemePath: vi.fn(),
    postSyncTiming: vi.fn(),
    renameThemePath: vi.fn(),
    restoreSectionVersion: vi.fn(),
    saveSyncedFile: vi.fn(),
    saveThemeFile: vi.fn(),
    storefrontPreviewUrl: vi.fn(),
    subscribeThemeEvents: vi.fn(() => () => {}),
  };
});
=======
vi.mock("@/lib/themeApi", () => ({
  listThemeFiles: vi.fn(async () => ({
    files: [],
    store: "store-123",
    storefrontUrl: "https://example.com",
    theme: null,
  })),
  getSyncedSections: vi.fn(async () => ({})),
  getSectionHistory: vi.fn(),
  getThemeLibrary: vi.fn(async () => ({ themes: [], presets: [], max: 5 })),
  deleteThemePath: vi.fn(),
  postSyncTiming: vi.fn(),
  renameThemePath: vi.fn(),
  restoreSectionVersion: vi.fn(),
  saveSyncedFile: vi.fn(),
  saveThemeFile: vi.fn(),
  storefrontPreviewUrl: vi.fn(),
  subscribeThemeEvents: vi.fn(() => () => {}),
}));
>>>>>>> f76e400cb9a298c732698cc78f567368f4bca77e

const STORES = [
  {
    storeId: "store-123",
    storeName: "Test Store",
    permissions: ["themes.manage", "themes.view"],
  },
];

function jsonResponse(body, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })
  );
}

function LocationSpy({ onChange }) {
  const location = useLocation();
  useEffect(() => {
    onChange(location);
  }, [location, onChange]);
  return null;
}

describe("BUG-007 /editor-demo route redirect", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url, init = {}) => {
        const target = String(url);
        if (target.includes("/api/v1/themes/events/")) {
          return new Promise((_resolve, reject) => {
            init.signal?.addEventListener("abort", () =>
              reject(new DOMException("Aborted", "AbortError"))
            );
          });
        }
        if (target.includes("/api/v1/stores/")) {
          return jsonResponse(STORES);
        }
        if (target.includes("/api/v1/feature-flags/")) {
          return jsonResponse({ flags: {} });
        }
        if (target.includes("/api/v1/themes/files/")) {
          return jsonResponse({
            store: "store-123",
            storefrontUrl: "http://localhost:5173",
            files: [{ path: "layout/theme.liquid", content: "{{ content_for_layout }}" }],
          });
        }
        if (target.includes("/api/v1/themes/sections/")) {
          return jsonResponse({});
        }
        if (target.includes("/api/v1/themes/library/")) {
          return jsonResponse({ themes: [], presets: [], max: 5 });
        }
        return jsonResponse({});
      })
    );
  });

  afterEach(() => {
    cleanup();
    signOut();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("redirects unauthenticated users from /editor-demo to /auth/signin", async () => {
    signOut();

    render(
      <MemoryRouter initialEntries={["/editor-demo"]}>
        <App />
      </MemoryRouter>
    );

    // Unauthenticated user is redirected to sign-in page ("Welcome back")
    await waitFor(
      () => {
        expect(screen.getByRole("heading", { level: 1, name: /Welcome back/i })).toBeTruthy();
      },
      { timeout: 5000 }
    );
  });

  it("redirects authenticated user with themes.manage from /editor-demo to /admin/online-store/code", async () => {
    signIn({
      access: "valid-jwt-token",
      refresh: "valid-refresh-token",
      user: { email: "owner@example.com" },
      stores: STORES,
    });

    let currentLocation = null;
    render(
      <MemoryRouter initialEntries={["/editor-demo"]}>
        <LocationSpy onChange={(loc) => (currentLocation = loc)} />
        <App />
      </MemoryRouter>
    );

    // Should redirect to /admin/online-store/code and render the CodeWorkbench
    await waitFor(
      () => {
        expect(currentLocation?.pathname).toBe("/admin/online-store/code");
        expect(
          screen.getByText(/Back to customizer/i) || screen.queryByTestId("monaco-editor")
        ).toBeTruthy();
      },
      { timeout: 5000 }
    );
  });

  it("preserves query parameters when redirecting from /editor-demo to /admin/online-store/code", async () => {
    signIn({
      access: "valid-jwt-token",
      refresh: "valid-refresh-token",
      user: { email: "owner@example.com" },
      stores: STORES,
    });

    let currentLocation = null;
    render(
      <MemoryRouter initialEntries={["/editor-demo?theme=draft-1"]}>
        <LocationSpy onChange={(loc) => (currentLocation = loc)} />
        <App />
      </MemoryRouter>
    );

    await waitFor(
      () => {
        expect(currentLocation?.pathname).toBe("/admin/online-store/code");
        expect(currentLocation?.search).toBe("?theme=draft-1");
        expect(screen.getByText(/Back to customizer/i)).toBeTruthy();
      },
      { timeout: 5000 }
    );
  });
});
