import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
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
  const steps = ios
    ? (fr
      ? ["Dans Safari, touchez le bouton Partager (le carré avec une flèche).",
         "Choisissez « Sur l'écran d'accueil », puis « Ajouter ».",
         "Ouvrez le Hub depuis la nouvelle icône, touchez « Activer les notifications » ici, puis « Autoriser »."]
      : ["In Safari, tap the Share button (the square with an arrow).",
         "Choose “Add to Home Screen”, then “Add”.",
         "Open the Hub from the new icon, tap “Turn on notifications” here, then “Allow”."])
    : status === "denied"
    ? (fr
      ? ["Touchez le cadenas à côté de l'adresse hub.bischoolci.org.",
         "Ouvrez « Autorisations » ou « Notifications » et choisissez « Autoriser ».",
         "Rechargez la page, puis touchez « Activer les notifications »."]
      : ["Tap the lock next to the address hub.bischoolci.org.",
         "Open “Permissions” or “Notifications” and choose “Allow”.",
         "Reload the page, then tap “Turn on notifications”."])
    : (fr
      ? ["Touchez « Activer les notifications » ci-dessous.",
         "Quand votre téléphone le demande, touchez « Autoriser ».",
         "C'est fait : chaque nouvelle notification de la cloche arrive aussi sur votre téléphone."]
      : ["Tap “Turn on notifications” below.",
         "When your phone asks, tap “Allow”.",
         "That's it: every new bell notification now also arrives on your phone."]);
  return (
    <section className="bsf-card" style={{ borderLeft: "4px solid #801524" }} aria-label={fr ? "Activer les notifications" : "Turn on notifications"}>
      <h3 style={{ margin: "0 0 6px", display: "flex", alignItems: "center", gap: 8 }}>
        <Bell size={18} aria-hidden="true" /> {fr ? "Activez les notifications" : "Turn on notifications"}
      </h3>
      <p className="bsf-muted" style={{ margin: "0 0 10px", fontSize: 14 }}>
        {fr
          ? "Recevez les messages de l'école, les absences, le car et les nouvelles de votre enfant dès qu'ils sont envoyés, sans ouvrir le Hub."
          : "Get school messages, absence alerts, bus alerts and news about your child as soon as they are sent, without opening the Hub."}
      </p>
      <ol style={{ margin: "0 0 10px", paddingLeft: 20, fontSize: 14, lineHeight: 1.6 }}>
        {steps.map((s) => <li key={s}>{s}</li>)}
      </ol>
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
