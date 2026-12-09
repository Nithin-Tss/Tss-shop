// Which of the store's themes the customizer and code editor are working on.
// Nothing chosen = the published theme. A draft is chosen on the Online store page ("Customize" / "Code editor")
// and sent with every theme request as X-Theme-Id (see lib/api.js). It lives in this tab only.
import { useEffect, useRef } from "react";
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

// ---- Unsaved-changes guard (shared by the customizer, the code editor and the draft bar) ----
// The open editor registers { dirty(), save(): Promise<boolean>, discard?() } while it is mounted.
let leaveGuard = null;

export function hasUnsavedChanges() {
  return !!leaveGuard && !!leaveGuard.dirty();
}

// Resolves true when it is fine to leave: nothing changed, or the user chose Save (and it worked) or Discard.
// Resolves false for Stay.
export function confirmLeave() {
  const guard = leaveGuard;
  if (!guard || !guard.dirty()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "leave-guard-title");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;box-sizing:border-box;background:rgba(0,0,0,.4);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);font-family:inherit";
    const box = document.createElement("div");
    box.style.cssText =
      "background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-radius:16px;padding:24px;max-width:448px;width:100%;box-sizing:border-box;margin:auto;max-height:calc(100vh - 32px);overflow-y:auto;box-shadow:0 25px 50px -12px rgba(0,0,0,.25)";
    // Small screens: buttons share the row evenly and stay easy to tap.
    const narrow =
      typeof window.matchMedia === "function" && window.matchMedia("(max-width:480px)").matches;
    const head = document.createElement("div");
    head.style.cssText = "display:flex;align-items:center;gap:14px;margin:0 0 16px";
    const icon = document.createElement("div");
    icon.setAttribute("aria-hidden", "true");
    icon.style.cssText =
      "display:flex;flex:none;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:rgba(176,141,87,.1);color:#8f6b32;border:1px solid rgba(176,141,87,.2)";
    icon.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
    const text = document.createElement("h3");
    text.id = "leave-guard-title";
    text.textContent = "You have unsaved changes. Save or discard?";
    text.style.cssText =
      "margin:0;min-width:0;flex:1;font-size:16px;font-weight:700;line-height:1.375;color:#0f172a";
    head.append(icon, text);
    const msg = document.createElement("p");
    msg.setAttribute("role", "alert");
    msg.style.cssText = "margin:0 0 12px;font-size:12px;line-height:1.5;color:#dc2626;display:none";
    const row = document.createElement("div");
    row.style.cssText =
      "display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;padding-top:16px;border-top:1px solid #f1f5f9";
    const onKey = (e) => {
      if (e.key === "Escape" && !save.disabled) {
        e.preventDefault();
        done(false);
      }
    };
    const done = (value) => {
      window.removeEventListener("keydown", onKey, true);
      overlay.remove();
      resolve(value);
    };
    const mk = (label, base, hover, ring, onClick) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText = `padding:8px 16px;border-radius:12px;font-size:12px;font-weight:600;font-family:inherit;line-height:1.5;cursor:pointer;transition:background-color .15s,opacity .15s,box-shadow .15s;outline:none;${narrow ? "flex:1 1 0;min-width:0;padding:10px 12px;" : "flex:0 1 auto;"}${base}`;
      const rest = base;
      b.onmouseenter = () => {
        if (!b.disabled) b.style.cssText += hover;
      };
      b.onmouseleave = () => {
        b.style.cssText += rest;
      };
      b.onfocus = () => {
        b.style.boxShadow = `0 0 0 2px ${ring}`;
      };
      b.onblur = () => {
        b.style.boxShadow = "none";
      };
      b.onclick = onClick;
      row.appendChild(b);
      return b;
    };
    const outline = "border:1px solid #cbd5e1;background:#fff;color:#334155;";
    const outlineHover = "background:#f8fafc;color:#0f172a;";
    const stay = mk("Stay", outline, outlineHover, "rgba(176,141,87,.2)", () => done(false));
    const discard = mk(
      "Discard",
      "border:1px solid #cbd5e1;background:#fff;color:#dc2626;",
      "background:#fef2f2;",
      "rgba(220,38,38,.3)",
      () => {
        guard.discard?.();
        done(true);
      }
    );
    const save = mk(
      "Save",
      "border:0;background:#b08d57;color:#fff;box-shadow:none;",
      "background:#97733e;",
      "rgba(176,141,87,.3)",
      async () => {
        const all = [save, discard, stay];
        const setBusy = (v) =>
          all.forEach((el) => {
            el.disabled = v;
            el.style.opacity = v ? ".5" : "1";
            el.style.cursor = v ? "not-allowed" : "pointer";
          });
        setBusy(true);
        save.textContent = "Saving…";
        let ok = false;
        try {
          ok = await guard.save();
        } catch {}
        if (ok) return done(true);
        setBusy(false);
        save.textContent = "Save";
        msg.textContent = "Could not save. Try again, discard, or stay.";
        msg.style.display = "block";
      }
    );
    window.addEventListener("keydown", onKey, true);
    box.append(head, msg, row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    save.focus();
  });
}

// Onclick helper for in-app links: asks first when there are unsaved changes.
export function guardLinkClick(event, navigate, to) {
  if (!hasUnsavedChanges()) return;
  event.preventDefault();
  confirmLeave().then((ok) => ok && navigate(to));
}

// Registers the guard while the component is mounted: also covers closing/refreshing the tab and the
// browser Back button.
export function useLeaveGuard(guard) {
  const ref = useRef(guard);
  ref.current = guard;
  const dirty = !!guard.dirty();

  // One stable entry per mounted component. It is re-asserted after every render (so a cleanup of
  // another component, e.g. the customizer unmounting late, cannot leave it empty) and only ever
  // removed by the component that registered it.
  const mine = useRef(null);
  if (!mine.current) {
    mine.current = {
      dirty: () => ref.current.dirty(),
      save: () => ref.current.save(),
      discard: () => ref.current.discard?.(),
    };
  }
  useEffect(() => {
    leaveGuard = mine.current;
  });
  useEffect(() => {
    const entry = mine.current;
    return () => {
      if (leaveGuard === entry) leaveGuard = null;
    };
  }, []);

  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    // Browser Back: put one extra history entry on top, and ask when it is popped
    window.history.pushState({ ...window.history.state, __leaveGuard: 1 }, "");
    let asking = false;
    const onPop = () => {
      if (asking) return;
      asking = true;
      window.history.pushState({ ...window.history.state, __leaveGuard: 1 }, "");
      confirmLeave().then((ok) => {
        asking = false;
        if (!ok) return;
        window.removeEventListener("popstate", onPop);
        window.history.go(-2); // past the extra entry and the page itself
      });
    };
    window.addEventListener("popstate", onPop);

    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("popstate", onPop);
      // Saved in place: drop the extra entry again (not when we navigated away)
      if (window.history.state?.__leaveGuard) window.history.back();
    };
  }, [dirty]);
}
