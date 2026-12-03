import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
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
vi.mock("@/lib/themeApi", () => ({
  listThemeFiles: vi.fn(async () => ({
    files: [],
    store: "store-123",
    storefrontUrl: "https://example.com",
    theme: null,
  })),
  getSyncedSections: vi.fn(async () => ({})),
  getSectionHistory: vi.fn(),
  deleteThemePath: vi.fn(),
  postSyncTiming: vi.fn(),
  renameThemePath: vi.fn(),
  restoreSectionVersion: vi.fn(),
  saveSyncedFile: vi.fn(),
  saveThemeFile: vi.fn(),
  storefrontPreviewUrl: vi.fn(),
  subscribeThemeEvents: vi.fn(() => () => {}),
}));

describe("BUG-007 /editor-demo route redirect", () => {
  afterEach(() => {
    cleanup();
    signOut();
    vi.restoreAllMocks();
  });

  it("redirects unauthenticated users from /editor-demo to /auth/signin", async () => {
    signOut();

    render(
      <MemoryRouter initialEntries={["/editor-demo"]}>
        <App />
      </MemoryRouter>
    );

    // Unauthenticated user is redirected to sign-in page ("Welcome back")
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: /Welcome back/i })).toBeTruthy();
    });
  });

  it("redirects authenticated user with themes.manage from /editor-demo to /admin/online-store/code", async () => {
    signIn({
      access: "valid-jwt-token",
      refresh: "valid-refresh-token",
      user: { email: "owner@example.com" },
      stores: [
        {
          storeId: "store-123",
          storeName: "Test Store",
          permissions: ["themes.manage", "themes.view"],
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/editor-demo"]}>
        <App />
      </MemoryRouter>
    );

    // Should redirect to /admin/online-store/code and render the CodeWorkbench
    await waitFor(() => {
      expect(
        screen.getByText(/Back to customizer/i) || screen.queryByTestId("monaco-editor")
      ).toBeTruthy();
    });
  });
});
