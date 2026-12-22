// Error alerts (6 Dec 2026): when something breaks on someone's phone or computer,
// the Hub records it (log_client_error) so the Director sees it on the Leadership screen
// and in an evening bell notice, instead of hearing about it days later.
// Nothing personal is sent: the error message, the screen, the browser, the app version.
import { supabase } from "./supabaseClient";

const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev";
const sent = new Set();
let count = 0;
let currentScreen = "";

export function setErrorScreen(screen) { currentScreen = screen || ""; }

// Messages that are not Hub bugs (browser extensions, harmless browser warnings).
const IGNORE = [/ResizeObserver loop/i, /^Script error\.?$/i, /extension:\/\//i, /Non-Error promise rejection captured/i];

export function reportError(err, extra = {}) {
  try {
    const message = String((err && (err.message || err.reason)) || err || "Unknown error").slice(0, 500);
    if (IGNORE.some((r) => r.test(message))) return;
    const key = `${message}|${extra.screen || currentScreen}`;
    if (sent.has(key) || count >= 10) return; // once per error, at most 10 per visit
    sent.add(key); count++;
    supabase.rpc("log_client_error", {
      p: {
        kind: extra.kind || "error",
        message,
        stack: String((err && err.stack) || extra.stack || "").slice(0, 3000),
        screen: extra.screen || currentScreen,
        url: `${window.location.pathname}${window.location.hash || ""}`.slice(0, 300),
        version: APP_VERSION,
        ua: navigator.userAgent.slice(0, 300)
      }
    }).then(() => {}, () => {});
  } catch (e) { /* never let error reporting break the page */ }
}

// After an update, a page left open may ask for a screen file that no longer exists.
// Reload once (not in a loop) so the person gets the new version.
function reloadForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem("bs-reloaded-for-update") || 0);
    if (Date.now() - last < 60000) return false;
    sessionStorage.setItem("bs-reloaded-for-update", String(Date.now()));
  } catch (e) { /* private mode: reload anyway */ }
  window.location.reload();
  return true;
}
export const isChunkError = (err) => /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|error loading dynamically imported|ChunkLoadError/i.test(String((err && err.message) || err || ""));

export function installErrorReporter() {
  // Don't call event.preventDefault() here: the import would then "succeed" with nothing in it, and the
  // screen would crash ("reading 'default'") before the reload (22 Dec 2026).
  window.addEventListener("vite:preloadError", () => { reloadForNewVersion(); });
  window.addEventListener("error", (e) => {
    if (isChunkError(e.error || e.message) && reloadForNewVersion()) return;
    reportError(e.error || e.message, { kind: "error", stack: e.error && e.error.stack });
  });
  window.addEventListener("unhandledrejection", (e) => {
    if (isChunkError(e.reason) && reloadForNewVersion()) return;
    reportError(e.reason, { kind: "promise" });
  });
}

// Used by the screen error boundary: a screen file that failed to load after an update
// reloads the page; anything else is reported.
export function handleScreenError(error, screen) {
  if (isChunkError(error) && reloadForNewVersion()) return;
  reportError(error, { kind: "screen", screen });
}
