import { useEffect, useState } from "react";
import { pushStatus, turnOnPush, resyncPush } from "../lib/push";
import { useLanguage } from "../lib/i18n";

// Dashboard card (Dec 2026): helps families and staff put the Hub on their phone's home
// screen and turn on notifications. Only 11 of 47 parents had notifications on.
// Hidden once notifications are on; "Later" hides it for 14 days on this device.

const HIDE_KEY = "bs-get-app-hidden-until";
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;

// Android/Chrome offers its own "Install" prompt; keep it for when the person taps our button.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__bsInstallPrompt = e; });
}

export default function GetTheApp() {
  const { language } = useLanguage();
  const fr = language === "fr";
  const [status, setStatus] = useState("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [hidden, setHidden] = useState(() => {
    try { return Number(localStorage.getItem(HIDE_KEY) || 0) > Date.now(); } catch (e) { return false; }
  });
  const [canInstall, setCanInstall] = useState(() => !!(typeof window !== "undefined" && window.__bsInstallPrompt));

  useEffect(() => {
    pushStatus().then((st) => { setStatus(st); if (st === "on") resyncPush(); }).catch(() => setStatus("unsupported"));
    const onPrompt = () => setCanInstall(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (hidden || status === "loading" || status === "on" || status === "unsupported") return null;

  const later = () => {
    try { localStorage.setItem(HIDE_KEY, String(Date.now() + 14 * 86400000)); } catch (e) { /* ignore */ }
    setHidden(true);
  };
  const install = async () => {
    const p = window.__bsInstallPrompt;
    if (!p) return;
    p.prompt();
    try { await p.userChoice; } catch (e) { /* ignore */ }
    window.__bsInstallPrompt = null;
    setCanInstall(false);
  };
  const turnOn = async () => {
    setBusy(true); setMsg("");
    try {
      const st = await turnOnPush();
      setStatus(st);
      if (st === "denied") setMsg(fr ? "Les notifications sont bloquées. Autorisez-les dans les réglages du navigateur." : "Notifications are blocked. Allow them in your browser's settings.");
    } catch (e) {
      setMsg(fr ? "Cela n'a pas fonctionné. Réessayez dans un instant." : "That didn't work. Please try again in a moment.");
    }
    setBusy(false);
  };

  const ios = isIOS() && !isStandalone();
  return (
    <section className="bsf-card" style={{ borderLeft: "4px solid #801524" }} aria-label={fr ? "Le Hub sur votre téléphone" : "The Hub on your phone"}>
      <h3 style={{ margin: "0 0 6px" }}>{fr ? "Le Hub sur votre téléphone" : "Get the Hub on your phone"}</h3>
      <p className="bsf-muted" style={{ margin: "0 0 10px", fontSize: 14 }}>
        {fr
          ? "Recevez tout de suite les messages de l'école, les absences, le car et les nouvelles de votre enfant, sans avoir à ouvrir le Hub."
          : "Get school messages, absence alerts, bus alerts and news about your child the moment they arrive, without opening the Hub."}
      </p>
      {ios ? (
        <ol style={{ margin: "0 0 10px", paddingLeft: 20, fontSize: 14, lineHeight: 1.6 }}>
          <li>{fr ? "Dans Safari, touchez le bouton Partager (le carré avec une flèche)." : "In Safari, tap the Share button (the square with an arrow)."}</li>
          <li>{fr ? "Choisissez « Sur l'écran d'accueil », puis « Ajouter »." : "Choose “Add to Home Screen”, then “Add”."}</li>
          <li>{fr ? "Ouvrez le Hub depuis la nouvelle icône, puis touchez « Activer » ici." : "Open the Hub from the new icon, then tap “Turn on” here."}</li>
        </ol>
      ) : status === "denied" ? (
        <p style={{ margin: "0 0 10px", fontSize: 14 }}>
          {fr ? "Les notifications sont bloquées pour le Hub. Ouvrez les réglages du navigateur, section Notifications, et autorisez hub.bischoolci.org." : "Notifications are blocked for the Hub. Open your browser's settings, Notifications, and allow hub.bischoolci.org."}
        </p>
      ) : null}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        {!ios && status === "off" && (
          <button type="button" className="bsf-btn" onClick={turnOn} disabled={busy}>
            {busy ? "…" : fr ? "Activer les notifications" : "Turn on notifications"}
          </button>
        )}
        {!ios && canInstall && (
          <button type="button" className="bsf-btn-ghost" onClick={install}>{fr ? "Ajouter à l'écran d'accueil" : "Add to home screen"}</button>
        )}
        <button type="button" className="bsf-textbtn" onClick={later}>{fr ? "Plus tard" : "Later"}</button>
      </div>
      {msg && <p className="bsf-formerror" style={{ marginBottom: 0 }}>{msg}</p>}
    </section>
  );
}
