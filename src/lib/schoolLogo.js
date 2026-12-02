import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

// The school logo, everywhere on the Hub (Myri, 2 Dec 2026).
// The logo uploaded in Settings is saved in its own small row
// ("brightsteps-hub-logo"), readable by everyone, even before signing in.
// Every screen, print-out and the browser tab icon use that logo, so a new
// upload shows up for staff, parents and students without changing any code.
// /logo.png is only a fallback for the very first moment, before it loads.

const ROW_KEY = "brightsteps-hub-logo";
const CACHE_KEY = "bsh-school-logo";
export const FALLBACK_LOGO = "/logo.png";

function readCache() {
  try { return window.localStorage.getItem(CACHE_KEY) || ""; } catch { return ""; }
}
function writeCache(url) {
  try { window.localStorage.setItem(CACHE_KEY, url); } catch { /* storage full or blocked: fine */ }
}

let current = readCache();
const listeners = new Set();
let loading = null;

// Show the logo in the browser tab and on the phone's home-screen shortcut.
// The browser and phone icons are fixed files (the B·I·S blocks), which read
// better at small sizes than the full logo, so they are not changed here.
// eslint-disable-next-line no-unused-vars
function applyIcons(url) {
  return;
  // eslint-disable-next-line no-unreachable
  ["icon", "apple-touch-icon"].forEach((rel) => {
    let link = document.querySelector(`link[rel="${rel}"]`);
    if (!link) {
      link = document.createElement("link");
      link.rel = rel;
      document.head.appendChild(link);
    }
    link.href = url;
  });
}

export function loadSchoolLogo(force = false) {
  if (loading && !force) return loading;
  loading = supabase
    .from("app_storage")
    .select("value")
    .eq("key", ROW_KEY)
    .eq("shared", true)
    .maybeSingle()
    .then(({ data, error }) => {
      if (error || !data?.value) return current;
      if (data.value !== current) {
        current = data.value;
        writeCache(current);
        listeners.forEach((fn) => fn(current));
      }
      applyIcons(current);
      return current;
    })
    .catch(() => current);
  return loading;
}

// Called by Settings right after a new logo is uploaded, so it changes at once.
export function setSchoolLogo(url) {
  current = url || "";
  writeCache(current);
  applyIcons(current || FALLBACK_LOGO);
  listeners.forEach((fn) => fn(current));
}

// For print-outs built as plain HTML: the logo right now (full address).
export function schoolLogoNow() {
  const url = current || FALLBACK_LOGO;
  return url.startsWith("data:") || url.startsWith("http") ? url : window.location.origin + url;
}

// For screens: the logo, updated as soon as it loads or changes.
export function useSchoolLogo() {
  const [url, setUrl] = useState(current || FALLBACK_LOGO);
  useEffect(() => {
    const fn = (u) => setUrl(u || FALLBACK_LOGO);
    listeners.add(fn);
    loadSchoolLogo();
    return () => { listeners.delete(fn); };
  }, []);
  return url;
}

if (typeof window !== "undefined") {
  if (current) applyIcons(current);
  loadSchoolLogo();
}
