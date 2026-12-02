// Which of the store's themes the customizer and code editor are working on.
// Nothing chosen = the published theme. A draft is chosen on the Online store page ("Customize" / "Code editor")
// and sent with every theme request as X-Theme-Id (see lib/api.js). It lives in this tab only.
import { getSession } from "@/lib/auth";

const KEY = "tss-editing-theme";

function storeId() {
  try {
    return getSession()?.storeId || localStorage.getItem("tss-store-id") || "";
  } catch {
    return "";
  }
}

export function getEditingThemeId() {
  try {
    if (typeof window !== "undefined" && window.location?.search) {
      const urlTheme = new URLSearchParams(window.location.search).get("theme");
      if (urlTheme) {
        setEditingThemeId(urlTheme);
        return urlTheme;
      }
    }
    const saved = JSON.parse(sessionStorage.getItem(KEY) || "null");
    return saved && saved.storeId === storeId() ? saved.themeId : "";
  } catch {
    return "";
  }
}

export function setEditingThemeId(themeId) {
  try {
    // Always record a choice, even "" (the published theme): that's what lets
    // hasChosenTheme() tell "picked the live theme on purpose" apart from "never picked".
    sessionStorage.setItem(KEY, JSON.stringify({ storeId: storeId(), themeId: themeId || "" }));
  } catch {}
}

// Whether this tab has an explicit choice recorded for the current store (a draft id, or ""
// for "edit the published theme"). False means no one has chosen yet, so a caller about to
// edit theme settings must not silently fall back to the published theme.
export function hasChosenTheme() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || "null");
    return !!saved && saved.storeId === storeId();
  } catch {
    return false;
  }
}
