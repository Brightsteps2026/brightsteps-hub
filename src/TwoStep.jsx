// Two-step sign-in (Myri, 22 Dec 2026): the password, then a 6-digit code from an authenticator app.
// Off until the person turns it on in Settings. Supabase keeps the codes; the Hub never sees the secret again.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { COLORS, input, primaryBtn, ghostBtn, pill } from "./ui/tokens";

const cleanCode = (v) => String(v || "").replace(/\D/g, "").slice(0, 6);
const TEXT = {
  en: {
    title: "Two-step sign-in", ask: "Open the authenticator app on your phone and type the 6-digit code for BrightSteps Hub.",
    code: "6-digit code", check: "Continue", checking: "Checking…", wrong: "That code is not right. Wait for the next one and try again.",
    failed: "The code could not be checked. Please check your internet connection and try again.", out: "Sign out",
    lost: "No phone with you? Use the second device you added. Otherwise, ask for your two-step sign-in to be reset."
  },
  fr: {
    title: "Connexion en deux étapes", ask: "Ouvrez l'application d'authentification sur votre téléphone et saisissez le code à 6 chiffres de BrightSteps Hub.",
    code: "Code à 6 chiffres", check: "Continuer", checking: "Vérification…", wrong: "Ce code n'est pas correct. Attendez le suivant et réessayez.",
    failed: "Le code n'a pas pu être vérifié. Vérifiez votre connexion internet et réessayez.", out: "Se déconnecter",
    lost: "Vous n'avez pas votre téléphone ? Utilisez le deuxième appareil que vous avez ajouté. Sinon, demandez la réinitialisation de la connexion en deux étapes."
  }
};
const isWrongCode = (e) => /invalid|expired|mfa_verification/i.test(`${e?.code || ""} ${e?.message || ""}`);

// True when this sign-in still needs the code.
export async function needsCode() {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return false;
  return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

// The code works with any device the person registered: try each one.
async function verifyWithAny(code) {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  let last = new Error("No device");
  for (const f of data?.totp || []) {
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code });
    if (!e) return;
    last = e;
    if (!isWrongCode(e)) break;
  }
  throw last;
}

export function TwoStepChallenge({ lang, styles, onDone, onSignOut }) {
  const L = TEXT[lang] || TEXT.en;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await verifyWithAny(code); onDone(); }
    catch (x) { setErr(isWrongCode(x) ? L.wrong : L.failed); setCode(""); }
    setBusy(false);
  };
  return (
    <form onSubmit={submit}>
      <h1 style={styles.title}>{L.title}</h1>
      <p style={styles.subtitle}>{L.ask}</p>
      <label style={styles.label} htmlFor="two-step-code">{L.code}</label>
      <input id="two-step-code" autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(cleanCode(e.target.value))}
        style={{ ...styles.input, fontSize: 24, letterSpacing: 8, textAlign: "center" }} className="bsh-input" />
      {err && <p style={styles.error} role="alert">{err}</p>}
      <button type="submit" disabled={busy || code.length !== 6} style={styles.button} className="bsh-btn">{busy ? L.checking : L.check}</button>
      <button type="button" onClick={onSignOut} className="bsh-btn-ghost"
        style={{ ...styles.button, marginTop: 10, background: "transparent", color: "#801524", border: "1px solid #E2C6CB", boxShadow: "none" }}>{L.out}</button>
      <p style={{ ...styles.subtitle, fontSize: 13, marginTop: 14 }}>{L.lost}</p>
    </form>
  );
}

// Settings (staff screen, English only): turn on, add a second device, turn off.
export function TwoStepSettings() {
  const [factors, setFactors] = useState(null);
  const [setup, setSetup] = useState(null); // { id, qr, secret }
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const pendingId = useRef(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) { setMsg("Could not read your two-step sign-in. Please try again."); setFactors([]); return; }
    setFactors(data?.totp || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  // Leaving halfway: forget the unfinished device.
  useEffect(() => () => { if (pendingId.current) supabase.auth.mfa.unenroll({ factorId: pendingId.current }).catch(() => {}); }, []);

  const start = async () => {
    setBusy(true); setMsg("");
    const { data: old } = await supabase.auth.mfa.listFactors();
    for (const f of (old?.all || []).filter((x) => x.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: "BrightSteps Hub", friendlyName: `Device ${new Date().toISOString().slice(0, 16)}` });
    setBusy(false);
    if (error) { setMsg("Could not start. Please try again in a minute."); return; }
    pendingId.current = data.id;
    setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setCode("");
  };
  const confirm = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: setup.id, code });
    setBusy(false);
    if (error) { setMsg(isWrongCode(error) ? "That code is not right. Wait for the next one and try again." : "The code could not be checked. Please try again."); setCode(""); return; }
    pendingId.current = null; setSetup(null); setMsg("Two-step sign-in is on for this device."); load();
  };
  const cancel = async () => {
    const id = pendingId.current; pendingId.current = null; setSetup(null); setMsg("");
    if (id) await supabase.auth.mfa.unenroll({ factorId: id });
  };
  const remove = async (f) => {
    const last = factors.length === 1;
    if (!window.confirm(last ? "Turn off two-step sign-in? Your password alone will open the Hub again." : "Remove this device? Its codes will stop working.")) return;
    setBusy(true); setMsg("");
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
    if (!error) await supabase.auth.refreshSession();
    setBusy(false);
    setMsg(error ? "Could not remove it. Sign out, sign in with your code, and try again." : last ? "Two-step sign-in is off." : "Device removed.");
    load();
  };
  if (!factors) return <p className="bsf-muted">Loading…</p>;
  const on = factors.length > 0;
  return (
    <div>
      <p style={{ margin: "0 0 8px" }}><span style={pill(on ? "ok" : "neutral")}>{on ? "On" : "Off"}</span></p>
      <p className="bsf-muted" style={{ margin: "0 0 10px" }}>After your password, the Hub asks for a 6-digit code from an app on your phone. Someone who learns your password still can't get in.</p>
      {factors.map((f, i) => (
        <div key={f.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "8px 0", borderTop: `1px solid ${COLORS.line}` }}>
          <span>Device {i + 1} <span className="bsf-muted">· added {new Date(f.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</span></span>
          <button type="button" style={ghostBtn} disabled={busy} onClick={() => remove(f)}>{on && factors.length === 1 ? "Turn off" : "Remove"}</button>
        </div>
      ))}
      {setup ? (
        <form onSubmit={confirm} style={{ marginTop: 10 }}>
          <ol style={{ margin: "0 0 10px", paddingLeft: 20, lineHeight: 1.6 }}>
            <li>On your phone, install <strong>Google Authenticator</strong> or <strong>Microsoft Authenticator</strong> (free).</li>
            <li>In the app, add an account and scan this square.</li>
            <li>Type the 6-digit code the app shows.</li>
          </ol>
          <img src={setup.qr} alt="Square to scan with your authenticator app" width={190} height={190} style={{ display: "block", background: "#FFFFFF", border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: 8 }} />
          <p className="bsf-muted" style={{ margin: "8px 0", overflowWrap: "anywhere" }}>Can't scan? Type this key in the app: <strong>{setup.secret}</strong></p>
          <label htmlFor="two-step-setup" className="bsf-muted">6-digit code</label>
          <input id="two-step-setup" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} style={{ ...input, fontSize: 20, letterSpacing: 6, maxWidth: 220, display: "block", margin: "4px 0 10px" }} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="submit" style={primaryBtn} disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Turn on"}</button>
            <button type="button" style={ghostBtn} disabled={busy} onClick={cancel}>Cancel</button>
          </div>
        </form>
      ) : (
        <button type="button" style={on ? ghostBtn : primaryBtn} disabled={busy} onClick={start}>{on ? "Add a second device" : "Set up two-step sign-in"}</button>
      )}
      {on && factors.length === 1 && !setup && <p className="bsf-muted" style={{ marginTop: 8 }}>Add a second device, such as a tablet. It is your way in if your phone is lost.</p>}
      {msg && <p role="status" style={{ marginTop: 8 }}>{msg}</p>}
    </div>
  );
}
