import { useSyncExternalStore } from "react";
import { apiGet } from "@/lib/api";

/*
 * FEATURE FLAGS
 *
 * The backend decides (apps/platform_admin/flags.py): a platform admin switches a flag, rolls it out
 * to a percentage of stores, or overrides it for one store (Platform admin → Feature flags).
 * GET /api/v1/feature-flags/ answers for the active store: { flags: { api_keys: true, ... } }.
 *
 * Until that answer arrives (and for visitors who are signed out, which the endpoint refuses),
 * the defaults below apply; VITE_FLAG_<NAME>=true|false in .env overrides a default.
 * The backend still enforces its flags; these only hide what it would refuse.
 *
 *   const flagsOn = useFlags();            // in a component: re-renders when the flags change
 *   {flagsOn("api_keys") && <ApiKeys />}
 */

// Keep in step with REGISTRY in the backend's flags.py
const defaults = {
  blog: true,
  api_keys: true,
  ai_page_builder: false, // AI page builder: off unless the platform enables it for the store
  help_assistant: false, // Help chat widget + "Talk to a human": off unless the platform enables it for the store
};

function fromEnv(name, fallback) {
  const value = import.meta.env[`VITE_FLAG_${name.toUpperCase()}`];
  if (value === undefined) return fallback;
  return value === "true" || value === "1";
}

let fromServer = {};
const listeners = new Set();

function publish(next) {
  fromServer = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => fromServer;

export function isEnabled(name) {
  if (name in fromServer) return Boolean(fromServer[name]);
  return fromEnv(name, defaults[name] ?? false);
}

// Re-renders the component whenever the flags change; returns isEnabled
export function useFlags() {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return isEnabled;
}

export function useFlag(name) {
  return useFlags()(name);
}

// Ask the backend for the active store's flags. A failed request keeps the last answer.
export async function loadFlags() {
  const res = await apiGet("/api/v1/feature-flags/");
  if (res.ok && res.data?.flags) publish(res.data.flags);
}

// Signed out or no store: back to the defaults
export function clearFlags() {
  if (Object.keys(fromServer).length) publish({});
}

/*
 * INSTALLED APPS
 *
 * The "Apps" catalog (apps/platform_admin/app_catalog.py): a store installs/uninstalls a free app
 * for itself from Admin > Apps (see pages/AdminApps.jsx). Installing sets that store's own feature
 * flag override; uninstalling clears it. The backend still enforces this; this only hides what it
 * would refuse (the "Add block" picker, the sidebar's Apps list, ...).
 *
 *   const installed = useInstalledApps();       // in a component: re-renders when it changes
 *   {installed("wishlist") && <WishlistBlockOption />}
 */

let apps = [];
const appsListeners = new Set();

function publishApps(next) {
  apps = next;
  appsListeners.forEach((listener) => listener());
}

function subscribeApps(listener) {
  appsListeners.add(listener);
  return () => appsListeners.delete(listener);
}

const getAppsSnapshot = () => apps;

export function isAppInstalled(key) {
  return apps.some((a) => a.key === key && a.installed);
}

// Re-renders the component whenever the catalog changes; returns isAppInstalled
export function useInstalledApps() {
  useSyncExternalStore(subscribeApps, getAppsSnapshot, getAppsSnapshot);
  return isAppInstalled;
}

export function useAppsCatalog() {
  return useSyncExternalStore(subscribeApps, getAppsSnapshot, getAppsSnapshot);
}

// GET /api/v1/apps/ for the active store: [{ key, name, installed, ... }]
export async function loadApps() {
  const res = await apiGet("/api/v1/apps/");
  if (res.ok && Array.isArray(res.data)) publishApps(res.data);
}

// Set after install/uninstall, so every reader (picker, sidebar) updates without a re-fetch.
// `patch` merges in any other fields the install/uninstall response returned (e.g. installedAt).
export function setAppInstalled(key, installed, patch = {}) {
  publishApps(apps.map((a) => (a.key === key ? { ...a, ...patch, installed } : a)));
}

// Signed out or no store: back to empty
export function clearApps() {
  if (apps.length) publishApps([]);
}
