import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

// The principal's handwritten signature on report cards (Myri, 14 Dec 2026).
// It is uploaded once in School settings and kept in its own small row
// ("brightsteps-hub-signature"), like the logo. Unlike the logo, only
// signed-in people can read it (see supabase/principal-signature.sql), so it
// never shows on the login screen or to anyone outside the Hub.
// Report cards show it above the principal's name, on screen and in print.

export const SIGNATURE_KEY = "brightsteps-hub-signature";

let current = "";
const listeners = new Set();
let loading = null;

export function loadPrincipalSignature(force = false) {
  if (loading && !force) return loading;
  loading = supabase
    .from("app_storage")
    .select("value")
    .eq("key", SIGNATURE_KEY)
    .eq("shared", true)
    .maybeSingle()
    .then(({ data, error }) => {
      if (error) return current;
      const next = typeof data?.value === "string" ? data.value : "";
      if (next !== current) {
        current = next;
        listeners.forEach((fn) => fn(current));
      }
      return current;
    })
    .catch(() => current);
  return loading;
}

// Called by Settings right after a new signature is uploaded or removed.
export function setPrincipalSignature(url) {
  current = url || "";
  listeners.forEach((fn) => fn(current));
}

// The signature image (a data URL), or "" when none is uploaded yet.
export function usePrincipalSignature() {
  const [url, setUrl] = useState(current);
  useEffect(() => {
    listeners.add(setUrl);
    loadPrincipalSignature();
    return () => { listeners.delete(setUrl); };
  }, []);
  return url;
}
