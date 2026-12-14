import { useEffect, useState } from "react";

// New-version banner (14 Dec 2026). An installed Hub (home screen) or an open tab keeps running the
// version it started with, so changes did not show until the app was fully closed. This checks the
// live site every 5 minutes and whenever the Hub comes back to the screen; when a new version is out,
// it shows a banner with a Refresh button. Also reloads once if an old screen file is gone after a release.

const entryOf = (html) => (String(html).match(/\/assets\/index-[\w-]+\.js/) || [])[0] || null;
const current = () => {
  const s = [...document.querySelectorAll("script[type=module][src]")].map((x) => x.getAttribute("src")).find((x) => /\/assets\/index-/.test(x || ""));
  return s ? entryOf(s) : null;
};

export default function UpdateBanner() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    const mine = current();
    if (!mine) return undefined;
    let stop = false;
    const check = async () => {
      if (stop || document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/?v=${Date.now()}`, { cache: "no-store" });
        const live = entryOf(await r.text());
        if (live && live !== mine) setReady(true);
      } catch { /* offline: try again later */ }
    };
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    const onPreloadError = () => {
      try {
        if (sessionStorage.getItem("bsf-reloaded-for-update")) return;
        sessionStorage.setItem("bsf-reloaded-for-update", "1");
      } catch { /* storage off */ }
      window.location.reload();
    };
    const t = setInterval(check, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("vite:preloadError", onPreloadError);
    check();
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("vite:preloadError", onPreloadError); };
  }, []);
  if (!ready) return null;
  return (
    <div role="status" style={{ position: "fixed", left: 12, right: 12, bottom: 12, zIndex: 9999, maxWidth: 520, margin: "0 auto",
      background: "#801524", color: "#fff", borderRadius: 12, padding: "12px 14px", display: "flex", gap: 12, alignItems: "center",
      boxShadow: "0 6px 24px rgba(0,0,0,.2)", fontSize: 14 }}>
      <span style={{ flex: 1 }}>A new version of the Hub is ready. / Une nouvelle version du Hub est disponible.</span>
      <button type="button" onClick={() => window.location.reload()}
        style={{ background: "#fff", color: "#801524", border: 0, borderRadius: 8, padding: "8px 12px", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
        Refresh / Actualiser
      </button>
    </div>
  );
}
