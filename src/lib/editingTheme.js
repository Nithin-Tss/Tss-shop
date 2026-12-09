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
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5);font-family:inherit";
    const box = document.createElement("div");
    box.style.cssText =
      "background:#fff;color:#111;border-radius:12px;padding:20px;max-width:400px;width:calc(100% - 32px);box-shadow:0 10px 40px rgba(0,0,0,.3)";
    const text = document.createElement("p");
    text.textContent = "You have unsaved changes. Save or discard?";
    text.style.cssText = "margin:0 0 16px;font-size:15px;font-weight:600";
    const msg = document.createElement("p");
    msg.style.cssText = "margin:-8px 0 12px;font-size:12px;color:#b91c1c;display:none";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap";
    const done = (value) => {
      overlay.remove();
      resolve(value);
    };
    const mk = (label, style, onClick) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText = `padding:6px 14px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;${style}`;
      b.onclick = onClick;
      row.appendChild(b);
      return b;
    };
    const stay = mk("Stay", "border:1px solid #cbd5e1;background:#fff;color:#111", () =>
      done(false)
    );
    const discard = mk("Discard", "border:1px solid #cbd5e1;background:#fff;color:#b91c1c", () => {
      guard.discard?.();
      done(true);
    });
    const save = mk("Save", "border:0;background:#ea580c;color:#fff", async () => {
      save.disabled = discard.disabled = stay.disabled = true;
      save.textContent = "Saving…";
      let ok = false;
      try {
        ok = await guard.save();
      } catch {}
      if (ok) return done(true);
      save.disabled = discard.disabled = stay.disabled = false;
      save.textContent = "Save";
      msg.textContent = "Could not save. Try again, discard, or stay.";
      msg.style.display = "block";
    });
    box.append(text, msg, row);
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

  useEffect(() => {
    leaveGuard = {
      dirty: () => ref.current.dirty(),
      save: () => ref.current.save(),
      discard: () => ref.current.discard?.(),
    };
    return () => {
      leaveGuard = null;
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
