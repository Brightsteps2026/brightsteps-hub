import React, { useState, useEffect, createContext, useContext, lazy, Suspense } from "react";
import { supabase } from "./lib/supabaseClient";
import { PICTURES, pictureById } from "./lib/pictures";
import { needsCode, TwoStepChallenge } from "./TwoStep";
const BusRun = lazy(() => import("./BusRun")); // only the bus account needs it
const PartnerFees = lazy(() => import("./PartnerFees")); // only partner accounts (our bank contact) see it, and nothing else

const AuthContext = createContext(null);
export function useAuth() {
  return useContext(AuthContext);
}

const BRAND_BURGUNDY = "#801524";
// Students log in with just their ID, not a real email. Under the hood we turn
// that ID into a fake-but-valid email address, since Supabase accounts need one.
const STUDENT_LOGIN_DOMAIN = "students.brightstepshub.local";

// Kept simple and self-contained here, since the login screen renders before
// the rest of the app's translation system has anything to work with.
const LOGIN_TEXT = {
  en: {
    title: "BrightSteps Hub",
    subtitle: "Please sign in to continue",
    staffParent: "Staff & Parent",
    student: "Student",
    email: "Email",
    studentId: "Student ID",
    studentIdPlaceholder: "e.g. 2026001",
    password: "Password",
    showPassword: "Show password",
    signIn: "Sign in",
    signingIn: "Signing in…",
    noAccount: "Don't have an account? Ask your BrightSteps administrator to create one for you.",
    invalidLogin: "That email or password is not right. Please check and try again.",
    invalidStudentLogin: "That student ID or password is not right. Please check and try again.",
    loginFailed: "We could not sign you in. Please check your connection and try again.",
    loading: "Loading BrightSteps Hub…",
    loadingAccount: "Loading your account…",
    noProfile: "Your account was created, but no profile has been set up for you yet. Please ask your BrightSteps administrator to add you in the profiles table.",
    signOut: "Sign out",
    welcome: "Welcome to BrightSteps Hub",
    choosePassword: "For your security, please choose your own password before continuing.",
    newPassword: "New password",
    newPasswordPlaceholder: "At least 8 characters",
    confirmPassword: "Confirm new password",
    settingPassword: "Setting password…",
    setPassword: "Set password and continue",
    passwordTooShort: "Password must be at least 8 characters.",
    passwordMismatch: "Passwords don't match.",
    passwordSetFailed: "Your password could not be saved. Please try again.",
    passwordSetupIncomplete: "Your password was saved, but we could not finish setting up your account. Please try again.",
    footer: "© BrightSteps International School",
    forgot: "Forgot password?",
    forgotTitle: "Reset your password",
    forgotHelp: "Enter the email you use for the Hub. We'll send you a link to choose a new password.",
    sendLink: "Send reset link",
    sendingLink: "Sending…",
    linkSent: "If this email has a Hub account, a reset link is on its way. Please check your inbox and your spam folder. The link works once and for a short time.",
    linkFailed: "We could not send the link. Please wait a minute and try again, or contact the school office.",
    backToSignIn: "Back to sign in",
    studentForgot: "Students: ask your teacher to reset your password.",
    picturesButton: "Young students: sign in with pictures",
    picturesTitle: "Sign in with pictures",
    picturesWho: "Who is signing in?",
    picturesSomeoneElse: "Someone else",
    picturesId: "Student ID (on your card)",
    picturesNext: "Next",
    picturesTap: "Tap your 3 pictures, in order.",
    picturesAgain: "Start again",
    picturesWrong: "Those pictures are not right. Try again.",
    picturesLocked: "Too many tries. Ask your teacher to unlock your pictures.",
    picturesNone: "Your pictures are not ready yet. Ask your teacher.",
    picturesBack: "Use my ID and password",
    picturesChecking: "Checking…",
    resetTitle: "Choose a new password",
    resetHelp: "Type your new password twice. You'll stay signed in afterwards.",
  },
  fr: {
    title: "BrightSteps Hub",
    subtitle: "Veuillez vous connecter pour continuer",
    staffParent: "Personnel et parents",
    student: "Élève",
    email: "E-mail",
    studentId: "Identifiant élève",
    studentIdPlaceholder: "ex. : 2026001",
    password: "Mot de passe",
    showPassword: "Afficher le mot de passe",
    signIn: "Se connecter",
    signingIn: "Connexion…",
    noAccount: "Vous n'avez pas de compte ? Demandez à l'administration de BrightSteps de vous en créer un.",
    invalidLogin: "L'adresse e-mail ou le mot de passe est incorrect. Veuillez vérifier et réessayer.",
    invalidStudentLogin: "L'identifiant élève ou le mot de passe est incorrect. Veuillez vérifier et réessayer.",
    loginFailed: "Connexion impossible. Veuillez vérifier votre connexion internet et réessayer.",
    loading: "Chargement de BrightSteps Hub…",
    loadingAccount: "Chargement de votre compte…",
    noProfile: "Votre compte a bien été créé, mais votre profil n'est pas encore configuré. Veuillez demander à l'administration de BrightSteps de l'ajouter.",
    signOut: "Se déconnecter",
    welcome: "Bienvenue sur BrightSteps Hub",
    choosePassword: "Pour votre sécurité, veuillez choisir votre propre mot de passe avant de continuer.",
    newPassword: "Nouveau mot de passe",
    newPasswordPlaceholder: "Au moins 8 caractères",
    confirmPassword: "Confirmer le nouveau mot de passe",
    settingPassword: "Enregistrement du mot de passe…",
    setPassword: "Enregistrer et continuer",
    passwordTooShort: "Le mot de passe doit contenir au moins 8 caractères.",
    passwordMismatch: "Les mots de passe ne correspondent pas.",
    passwordSetFailed: "Votre mot de passe n'a pas pu être enregistré. Veuillez réessayer.",
    passwordSetupIncomplete: "Votre mot de passe a été enregistré, mais la configuration de votre compte n'a pas pu être finalisée. Veuillez réessayer.",
    footer: "© BrightSteps International School",
    forgot: "Mot de passe oublié ?",
    forgotTitle: "Réinitialiser votre mot de passe",
    forgotHelp: "Saisissez l'adresse e-mail que vous utilisez pour le Hub. Nous vous enverrons un lien pour choisir un nouveau mot de passe.",
    sendLink: "Envoyer le lien",
    sendingLink: "Envoi…",
    linkSent: "Si cette adresse a un compte sur le Hub, un lien vous a été envoyé. Vérifiez votre boîte de réception et vos courriers indésirables. Le lien ne fonctionne qu'une fois et pour une courte durée.",
    linkFailed: "Le lien n'a pas pu être envoyé. Patientez une minute et réessayez, ou contactez le secrétariat de l'école.",
    backToSignIn: "Retour à la connexion",
    studentForgot: "Élèves : demandez à votre enseignant(e) de réinitialiser votre mot de passe.",
    picturesButton: "Petits élèves : se connecter avec des images",
    picturesTitle: "Se connecter avec des images",
    picturesWho: "Qui se connecte ?",
    picturesSomeoneElse: "Un autre élève",
    picturesId: "Identifiant élève (sur la carte)",
    picturesNext: "Suivant",
    picturesTap: "Touche tes 3 images, dans l'ordre.",
    picturesAgain: "Recommencer",
    picturesWrong: "Ce ne sont pas les bonnes images. Réessaie.",
    picturesLocked: "Trop d'essais. Demande à ton enseignant(e) de débloquer tes images.",
    picturesNone: "Tes images ne sont pas encore prêtes. Demande à ton enseignant(e).",
    picturesBack: "Utiliser mon identifiant et mon mot de passe",
    picturesChecking: "Vérification…",
    resetTitle: "Choisissez un nouveau mot de passe",
    resetHelp: "Saisissez deux fois votre nouveau mot de passe. Vous resterez connecté(e) ensuite.",
  }
};

export default function LoginGate({ children }) {
  const [session, setSession] = useState(undefined);
  // Two-step sign-in (22 Dec 2026): null while checking, true when the code is still to be typed.
  const [codeNeeded, setCodeNeeded] = useState(null);
  const checkCode = () => needsCode().catch(() => false).then(setCodeNeeded);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [loginMode, setLoginMode] = useState("staff"); // "staff" or "student"
  const [pictureMode, setPictureMode] = useState(false); // KG to Grade 2 picture sign-in (20 Dec 2026)
  const [loginLang, setLoginLang] = useState(() => {
    try { return localStorage.getItem("bsf-login-lang") || "en"; } catch { return "en"; }
  });
  const lt = LOGIN_TEXT[loginLang] || LOGIN_TEXT.en;
  // "bsf-login-lang-chosen" tells the app (lib/i18n.jsx) that this choice was
  // made just now, so it carries over to the parent's screens after sign-in.
  const setLoginLangPersisted = (lang) => {
    setLoginLang(lang);
    try {
      localStorage.setItem("bsf-login-lang", lang);
      localStorage.setItem("bsf-login-lang-chosen", "1");
    } catch {}
  };
  const [email, setEmail] = useState("");
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSetError, setPasswordSetError] = useState("");
  const [settingPassword, setSettingPassword] = useState(false);
  // Forgot password (3 Nov 2026): parents and staff reset their own password by email.
  const [forgotMode, setForgotMode] = useState(false);
  const [resetState, setResetState] = useState(""); // "", "sending", "sent", "failed"
  // Arrived from the email link: ask for a new password before anything else.
  const [recovery, setRecovery] = useState(() => {
    try { return /type=recovery/.test(window.location.hash || ""); } catch { return false; }
  });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setSession(newSession);
    });
    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // Checked at every sign-in and whenever the session changes. Outside the auth listener, which must not call Supabase.
  const sessionToken = session?.access_token;
  useEffect(() => {
    if (!sessionToken) { setCodeNeeded(null); return; }
    checkCode();
  }, [sessionToken]);

  useEffect(() => {
    // The logo lives in its own small, separate row, safely readable before
    // signing in, without exposing anything else about the school's data.
    let cancelled = false;
    supabase
      .from("app_storage")
      .select("value")
      .eq("key", "brightsteps-hub-logo")
      .eq("shared", true)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data?.value) return;
        setLogoUrl(data.value);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!session || codeNeeded !== false) {
      if (!session || codeNeeded) setProfile(null);
      return;
    }
    let cancelled = false;
    setProfileError("");
    supabase
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          setProfileError("noProfile");
          setProfile(null);
        } else {
          // Look-only accounts (Mr Patrick, 22 Dec 2026) open the admin screens; the database refuses changes.
          setProfile(data.look_only ? { ...data, role: "admin" } : data);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session, codeNeeded]);

  // A login ended elsewhere still looks signed in on this page, but receipts, AI drafts and
  // notifications are refused ("non-2xx"). Check with the server when the page opens, when it
  // comes back into view and every 5 minutes; if the login is gone, show the sign-in screen (8 Dec 2026).
  useEffect(() => {
    if (!session) return;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        const { error } = await supabase.auth.getUser();
        if (error && (error.status === 401 || error.status === 403 || /session/i.test(error.message || ""))) {
          await supabase.auth.signOut({ scope: "local" });
        }
      } catch (e) { /* offline: try again later */ }
      busy = false;
    };
    check();
    const timer = setInterval(check, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [session]);

  // Signs someone out automatically after 10 minutes of no activity, a normal
  // safety practice for a system holding student and family information.
  useEffect(() => {
    // The bus phone stays on the trip screen without being touched for long stretches
    // while it shares the bus location, so the bus account is not signed out when idle.
    if (!session || profile?.role === "bus") return;
    const IDLE_LIMIT_MS = 10 * 60 * 1000;
    let idleTimer;

    const resetTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        // Only this device (8 Dec 2026): signing out everywhere ended the person's
        // session on their other devices too, so the AI drafts there failed ("not signed in").
        supabase.auth.signOut({ scope: "local" });
      }, IDLE_LIMIT_MS);
    };

    const activityEvents = ["mousemove", "mousedown", "keydown", "touchstart", "scroll"];
    activityEvents.forEach((evt) => window.addEventListener(evt, resetTimer));
    // Reading a professional development course in another tab counts as activity (public/pd/sync.js).
    const onStorage = (e) => { if (e.key === "bs-hub-activity") resetTimer(); };
    window.addEventListener("storage", onStorage);
    resetTimer();

    return () => {
      clearTimeout(idleTimer);
      window.removeEventListener("storage", onStorage);
      activityEvents.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [session, profile?.role]);

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError("");
    setSubmitting(true);
    const loginEmail = loginMode === "student"
      ? `${studentId.replace(/[\s-]/g, "").toLowerCase()}@${STUDENT_LOGIN_DOMAIN}`
      : email.trim();
    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password,
    });
    setSubmitting(false);
    if (error) {
      // Show a friendly message, never the raw Supabase error or code.
      console.error("Sign-in failed", error);
      const badCredentials = error.code === "invalid_credentials" || /invalid login credentials/i.test(error.message || "");
      setFormError(badCredentials ? (loginMode === "student" ? "invalidStudentLogin" : "invalidLogin") : "loginFailed");
    }
  }

  async function handleSendReset(e) {
    e.preventDefault();
    setResetState("sending");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: "https://hub.bischoolci.org" });
    if (error) {
      console.error("Reset link failed", error);
      // Never reveal whether an email has an account; only rate limits and outages show as failures.
      setResetState(/rate|limit|429/i.test(`${error.status} ${error.message}`) || error.status >= 500 ? "failed" : "sent");
      return;
    }
    setResetState("sent");
  }

  async function handleSignOut() {
    await supabase.auth.signOut({ scope: "local" });
  }

  async function handleSetFirstPassword(e) {
    e.preventDefault();
    setPasswordSetError("");
    if (newPassword.length < 8) {
      setPasswordSetError("passwordTooShort");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordSetError("passwordMismatch");
      return;
    }
    setSettingPassword(true);
    const { error: pwError } = await supabase.auth.updateUser({ password: newPassword });
    if (pwError) {
      setSettingPassword(false);
      console.error("Could not set password", pwError);
      setPasswordSetError("passwordSetFailed");
      return;
    }
    // Changing the password can momentarily refresh the session token, so
    // make sure we have a current one before writing to the profiles table.
    await supabase.auth.refreshSession();
    let { error: profileUpdateError } = await supabase
      .from("profiles")
      .update({ password_changed: true })
      .eq("id", session.user.id);
    if (profileUpdateError) {
      // One retry in case the refreshed session hadn't propagated yet.
      await new Promise((r) => setTimeout(r, 800));
      ({ error: profileUpdateError } = await supabase
        .from("profiles")
        .update({ password_changed: true })
        .eq("id", session.user.id));
    }
    setSettingPassword(false);
    if (profileUpdateError) {
      console.error("Could not finish account setup", profileUpdateError);
      setPasswordSetError("passwordSetupIncomplete");
      return;
    }
    setProfile((p) => (p ? { ...p, password_changed: true } : p));
    setRecovery(false);
    setNewPassword(""); setConfirmPassword("");
    try { if (/type=recovery/.test(window.location.hash || "")) window.history.replaceState(null, "", window.location.pathname); } catch {}
  }

  if (session === undefined) {
    return (
      <div style={styles.centerScreen}>
        <BrandStyles />
        <p style={{ color: "#F0D9DD", fontFamily: "'Work Sans', sans-serif" }}>{lt.loading}</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div style={styles.centerScreen}>
        <BrandStyles />
        <div style={styles.card}>
          <div style={styles.langToggle}>
            <button
              type="button"
              onClick={() => setLoginLangPersisted("en")}
              style={{ ...styles.langButton, ...(loginLang === "en" ? styles.langButtonActive : {}) }}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLoginLangPersisted("fr")}
              style={{ ...styles.langButton, ...(loginLang === "fr" ? styles.langButtonActive : {}) }}
            >
              FR
            </button>
          </div>
          <Logo url="/logo-mark-wide.png?v=3" />
          <h1 style={styles.title}>{lt.title}</h1>
          <p style={styles.subtitle}>{lt.subtitle}</p>

          <div style={styles.modeToggle}>
            <button
              type="button"
              onClick={() => setLoginMode("staff")}
              style={{ ...styles.modeButton, ...(loginMode === "staff" ? styles.modeButtonActive : {}) }}
            >
              {lt.staffParent}
            </button>
            <button
              type="button"
              onClick={() => setLoginMode("student")}
              style={{ ...styles.modeButton, ...(loginMode === "student" ? styles.modeButtonActive : {}) }}
            >
              {lt.student}
            </button>
          </div>

          {forgotMode ? (
            <form onSubmit={handleSendReset}>
              <h2 style={{ ...styles.title, fontSize: 19, marginTop: 14 }}>{lt.forgotTitle}</h2>
              <p style={{ ...styles.subtitle, marginBottom: 6 }}>{lt.forgotHelp}</p>
              <label style={styles.label}>{lt.email}</label>
              <input type="email" required value={email} onChange={(e) => { setEmail(e.target.value); setResetState(""); }}
                style={styles.input} className="bsh-input" autoComplete="username" />
              {resetState === "sent" && <p style={{ ...styles.error, color: "#2E7D4F", textAlign: "left", lineHeight: 1.5 }}>{lt.linkSent}</p>}
              {resetState === "failed" && <p style={styles.error}>{lt.linkFailed}</p>}
              <button type="submit" disabled={resetState === "sending" || resetState === "sent"} style={styles.button} className="bsh-btn">
                {resetState === "sending" ? lt.sendingLink : lt.sendLink}
              </button>
              <button type="button" onClick={() => { setForgotMode(false); setResetState(""); }}
                style={{ ...styles.button, marginTop: 10, background: "transparent", color: "#801524", border: "1px solid #E2C6CB", boxShadow: "none" }} className="bsh-btn-ghost">
                {lt.backToSignIn}
              </button>
            </form>
          ) : loginMode === "student" && pictureMode ? (
            <PictureSignIn lt={lt} onBack={() => setPictureMode(false)} />
          ) : (
          <form onSubmit={handleSubmit}>
            {loginMode === "student" ? (
              <>
                <label style={styles.label}>{lt.studentId}</label>
                <input
                  type="text"
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  style={styles.input}
                  className="bsh-input"
                  autoComplete="username"
                  placeholder={lt.studentIdPlaceholder}
                />
              </>
            ) : (
              <>
                <label style={styles.label}>{lt.email}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={styles.input}
                  className="bsh-input"
                  autoComplete="username"
                />
              </>
            )}
            <label style={styles.label}>{lt.password}</label>
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={styles.input}
              className="bsh-input"
              autoComplete="current-password"
            />
            <label style={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={showPassword}
                onChange={(e) => setShowPassword(e.target.checked)}
              />
              <span style={{ marginLeft: 6 }}>{lt.showPassword}</span>
            </label>
            {formError && <p style={styles.error}>{lt[formError] || formError}</p>}
            <button type="submit" disabled={submitting} style={styles.button} className="bsh-btn">
              {submitting ? lt.signingIn : lt.signIn}
            </button>
            {loginMode === "student"
              ? <>
                  <button type="button" onClick={() => { setPictureMode(true); setFormError(""); }}
                    style={{ ...styles.button, marginTop: 10, background: "transparent", color: "#801524", border: "1px solid #E2C6CB", boxShadow: "none" }} className="bsh-btn-ghost">
                    {lt.picturesButton}
                  </button>
                  <p style={{ ...styles.footnote, marginTop: 14 }}>{lt.studentForgot}</p>
                </>
              : <button type="button" onClick={() => { setForgotMode(true); setFormError(""); setResetState(""); }}
                  style={{ background: "none", border: "none", color: "#801524", fontSize: 13.5, fontWeight: 600, marginTop: 14, cursor: "pointer", fontFamily: "'Work Sans', sans-serif", textDecoration: "underline" }}>
                  {lt.forgot}
                </button>}
          </form>
          )}
          <p style={styles.footnote}>
            {lt.noAccount}
          </p>
        </div>
        <div style={styles.footerBar}>
          <p style={styles.footerBarText}>{lt.footer}</p>
        </div>
      </div>
    );
  }

  if (profileError) {
    return (
      <div style={styles.centerScreen}>
        <BrandStyles />
        <div style={styles.card}>
          <Logo url="/logo-mark-wide.png?v=3" />
          <h1 style={styles.title}>BrightSteps Hub</h1>
          <p style={{ color: "#801524", marginTop: 16, fontFamily: "'Work Sans', sans-serif", fontSize: 14 }}>{lt[profileError] || profileError}</p>
          <button onClick={handleSignOut} style={{ ...styles.button, marginTop: 20 }} className="bsh-btn">
            {lt.signOut}
          </button>
        </div>
      </div>
    );
  }

  if (codeNeeded) {
    return (
      <div style={styles.centerScreen}>
        <BrandStyles />
        <div style={styles.card}>
          <Logo url="/logo-mark-wide.png?v=3" />
          <TwoStepChallenge lang={loginLang} styles={styles} onDone={checkCode} onSignOut={handleSignOut} />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div style={styles.centerScreen}>
        <BrandStyles />
        <p style={{ color: "#F0D9DD", fontFamily: "'Work Sans', sans-serif" }}>{lt.loadingAccount}</p>
      </div>
    );
  }

  if (!profile.password_changed || recovery) {
    return (
      <div style={styles.centerScreen}>
        <BrandStyles />
        <div style={styles.card}>
          <Logo url="/logo-mark-wide.png?v=3" />
          <h1 style={styles.title}>{recovery ? lt.resetTitle : lt.welcome}</h1>
          <p style={styles.subtitle}>
            {recovery ? lt.resetHelp : lt.choosePassword}
          </p>
          <form onSubmit={handleSetFirstPassword}>
            <label style={styles.label}>{lt.newPassword}</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              style={styles.input}
              className="bsh-input"
              autoComplete="new-password"
              placeholder={lt.newPasswordPlaceholder}
            />
            <label style={styles.label}>{lt.confirmPassword}</label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              style={styles.input}
              className="bsh-input"
              autoComplete="new-password"
            />
            {passwordSetError && <p style={styles.error}>{lt[passwordSetError] || passwordSetError}</p>}
            <button type="submit" disabled={settingPassword} style={styles.button} className="bsh-btn">
              {settingPassword ? lt.settingPassword : lt.setPassword}
            </button>
          </form>
          <button
            onClick={handleSignOut}
            style={{ ...styles.button, marginTop: 12, background: "transparent", color: "#801524", border: "1px solid #E2C6CB", boxShadow: "none" }}
            className="bsh-btn-ghost"
          >
            {lt.signOut}
          </button>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ session, profile, signOut: handleSignOut, updateProfileLocal: (patch) => setProfile((p) => (p ? { ...p, ...patch } : p)) }}>
      {profile.role === "bus" ? <Suspense fallback={null}><BusRun standalone onSignOut={handleSignOut} /></Suspense>
        : profile.role === "partner" ? <Suspense fallback={null}><PartnerFees onSignOut={handleSignOut} /></Suspense>
        : children}
    </AuthContext.Provider>
  );
}

function BrandStyles() {
  return (
    <style>{`
      .bsh-input:focus {
        outline: none;
        border-color: #801524 !important;
        box-shadow: 0 0 0 3px rgba(128, 21, 36, 0.12);
      }
      .bsh-btn:hover { box-shadow: 0 6px 16px rgba(128, 21, 36, 0.38); transform: translateY(-1px); }
      .bsh-btn:active { transform: translateY(0); }
      .bsh-btn-ghost:hover { background: #FBF1F2 !important; }
    `}</style>
  );
}

function Logo({ url }) {
  if (url) {
    return (
      <img
        src={url}
        alt="School logo"
        style={{
          height: 56, width: "auto", margin: "0 auto 16px",
          objectFit: "contain", display: "block"
        }}
      />
    );
  }
  return (
    <div
      style={{
        width: 52, height: 52, borderRadius: 14, margin: "0 auto 16px",
        background: "linear-gradient(135deg, #801524, #A02E3B)",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "'Fraunces', serif", fontWeight: 700, fontSize: 22, color: "#fff",
        boxShadow: "0 6px 16px rgba(128, 21, 36, 0.35)"
      }}
    >
      B
    </div>
  );
}

const styles = {
  centerScreen: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "linear-gradient(165deg, #801524 0%, #5C0F1A 55%, #2A0A10 100%)",
    padding: "20px 20px 56px",
    fontFamily: "'Work Sans', sans-serif",
    position: "relative",
  },
  footerBar: {
    position: "fixed",
    bottom: 0,
    left: 0,
    right: 0,
    background: "linear-gradient(135deg, #5C0F1A 0%, #2A0A10 100%)",
    padding: "16px 20px",
    textAlign: "center",
    zIndex: 10,
  },
  footerBarText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 13,
    fontFamily: "'Work Sans', sans-serif",
    margin: 0,
  },
  card: {
    background: "#fff",
    borderRadius: 20,
    padding: "36px 30px",
    width: "100%",
    maxWidth: 380,
    boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
    textAlign: "center",
  },
  title: { color: "#241012", margin: 0, fontSize: 25, fontFamily: "'Fraunces', serif", fontWeight: 600 },
  subtitle: { color: "#7A6A6C", marginTop: 8, marginBottom: 22, fontSize: 14, lineHeight: 1.4 },
  label: {
    display: "block",
    textAlign: "left",
    fontSize: 12.5,
    fontWeight: 600,
    color: "#3B2426",
    marginTop: 14,
    marginBottom: 5,
  },
  input: {
    width: "100%",
    padding: "11px 13px",
    borderRadius: 10,
    border: "1px solid #E5D9DA",
    fontSize: 15,
    fontFamily: "'Work Sans', sans-serif",
    boxSizing: "border-box",
    transition: "border-color 0.15s ease, box-shadow 0.15s ease",
  },
  button: {
    width: "100%",
    marginTop: 22,
    padding: "13px",
    borderRadius: 10,
    border: "none",
    background: "linear-gradient(135deg, #801524, #9c1c2c)",
    color: "#fff",
    fontSize: 15,
    fontWeight: 600,
    fontFamily: "'Work Sans', sans-serif",
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(128, 21, 36, 0.3)",
    transition: "box-shadow 0.15s ease, transform 0.15s ease",
  },
  error: { color: "#c0392b", fontSize: 13, marginTop: 10 },
  checkboxRow: {
    display: "flex",
    alignItems: "center",
    marginTop: 10,
    fontSize: 13,
    color: "#7A6A6C",
  },
  footnote: { fontSize: 12.5, color: "#A69698", marginTop: 22, lineHeight: 1.5 },
  modeToggle: {
    display: "flex",
    background: "#F5E4E6",
    borderRadius: 10,
    padding: 3,
    marginBottom: 6,
  },
  modeButton: {
    flex: 1,
    padding: "8px 10px",
    borderRadius: 8,
    border: "none",
    background: "transparent",
    color: "#7A2A34",
    fontSize: 13,
    fontWeight: 600,
    fontFamily: "'Work Sans', sans-serif",
    cursor: "pointer",
  },
  modeButtonActive: {
    background: "#fff",
    color: "#801524",
    boxShadow: "0 1px 3px rgba(128, 21, 36, 0.18)",
  },
  langToggle: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 4,
    marginBottom: 10,
  },
  langButton: {
    padding: "4px 10px",
    borderRadius: 100,
    border: "1px solid #EFD9DB",
    background: "transparent",
    color: "#A67680",
    fontSize: 11.5,
    fontWeight: 700,
    fontFamily: "'Work Sans', sans-serif",
    cursor: "pointer",
    letterSpacing: "0.02em",
  },
  langButtonActive: {
    background: "#801524",
    borderColor: "#801524",
    color: "#fff",
  },
};


// Picture sign-in for KG to Grade 2 (Myri, 20 Dec 2026): student ID, then 3 pictures in order.
// Checked by the student-logins edge function (5 wrong tries lock the code); on success it returns a
// one-time token that signs the child in. This device remembers the children who signed in here
// (first name and ID only), so next time the child just taps their name.
const KIDS_KEY = "bsf-picture-kids";
function PictureSignIn({ lt, onBack }) {
  const [kids, setKids] = useState(() => { try { return JSON.parse(localStorage.getItem(KIDS_KEY) || "[]"); } catch { return []; } });
  const [id, setId] = useState("");
  const [typing, setTyping] = useState(kids.length === 0);
  const [step, setStep] = useState("who");
  const [seq, setSeq] = useState([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const choose = (value) => { setId(String(value).replace(/[\s-]/g, "")); setSeq([]); setMsg(""); setStep("pics"); };
  const tap = async (pic) => {
    if (busy || seq.length >= 3) return;
    const next = [...seq, pic];
    setSeq(next);
    if (next.length < 3) return;
    setBusy(true); setMsg("");
    const { data, error } = await supabase.functions.invoke("student-logins", { body: { action: "picture_login", id, pictures: next } });
    if (error || !data?.ok) {
      setBusy(false); setSeq([]);
      const r = data?.reason;
      setMsg(r === "locked" ? lt.picturesLocked : r === "no_pictures" || r === "no_account" ? lt.picturesNone : lt.picturesWrong);
      return;
    }
    let res = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: "magiclink" });
    if (res.error) res = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: "email" });
    setBusy(false);
    if (res.error) { setSeq([]); setMsg(lt.picturesNone); return; }
    try {
      const list = [{ id, name: data.first_name || id }, ...kids.filter((k) => k.id !== id)].slice(0, 6);
      localStorage.setItem(KIDS_KEY, JSON.stringify(list));
      setKids(list);
    } catch {}
  };
  const tile = { border: "2px solid #E2C6CB", borderRadius: 16, background: "#fff", minHeight: 76, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" };
  return (
    <div style={{ marginTop: 14 }}>
      <h2 style={{ ...styles.title, fontSize: 19 }}>{lt.picturesTitle}</h2>
      {step === "who" && (
        <>
          {!typing && kids.length > 0 && (
            <>
              <p style={styles.subtitle}>{lt.picturesWho}</p>
              <div style={{ display: "grid", gap: 8 }}>
                {kids.map((k) => (
                  <button key={k.id} type="button" onClick={() => choose(k.id)} style={{ ...styles.button, marginTop: 0, fontSize: 18 }} className="bsh-btn">{k.name}</button>
                ))}
                <button type="button" onClick={() => setTyping(true)} style={{ ...styles.button, marginTop: 0, background: "transparent", color: "#801524", border: "1px solid #E2C6CB", boxShadow: "none" }} className="bsh-btn-ghost">{lt.picturesSomeoneElse}</button>
              </div>
            </>
          )}
          {typing && (
            <form onSubmit={(e) => { e.preventDefault(); if (id.trim()) choose(id.trim()); }}>
              <label style={styles.label}>{lt.picturesId}</label>
              <input value={id} onChange={(e) => setId(e.target.value)} inputMode="numeric" autoComplete="off" required style={{ ...styles.input, fontSize: 22, letterSpacing: 2 }} className="bsh-input" placeholder="2026001" />
              <button type="submit" style={styles.button} className="bsh-btn">{lt.picturesNext}</button>
            </form>
          )}
        </>
      )}
      {step === "pics" && (
        <>
          <p style={styles.subtitle}>{lt.picturesTap}</p>
          <div aria-live="polite" style={{ display: "flex", gap: 10, justifyContent: "center", margin: "6px 0 12px" }}>
            {[0, 1, 2].map((i) => {
              const p = pictureById(seq[i]);
              return <span key={i} style={{ width: 54, height: 54, borderRadius: 14, border: "2px dashed #E2C6CB", display: "inline-flex", alignItems: "center", justifyContent: "center", background: p ? "#FBF3F4" : "#fff" }}>{p ? <p.Icon size={30} color={p.color} aria-label={p.en} /> : null}</span>;
            })}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
            {PICTURES.map((p) => (
              <button key={p.id} type="button" aria-label={p.en} disabled={busy} onClick={() => tap(p.id)} style={tile}>
                <p.Icon size={38} color={p.color} strokeWidth={1.8} />
              </button>
            ))}
          </div>
          {busy && <p style={{ ...styles.footnote, marginTop: 10 }}>{lt.picturesChecking}</p>}
          {msg && <p style={styles.error}>{msg}</p>}
          <button type="button" onClick={() => { setSeq([]); setMsg(""); }} style={{ ...styles.button, background: "transparent", color: "#801524", border: "1px solid #E2C6CB", boxShadow: "none" }} className="bsh-btn-ghost">{lt.picturesAgain}</button>
        </>
      )}
      <button type="button" onClick={onBack} style={{ background: "none", border: "none", color: "#801524", fontSize: 13.5, fontWeight: 600, marginTop: 14, cursor: "pointer", fontFamily: "'Work Sans', sans-serif", textDecoration: "underline" }}>{lt.picturesBack}</button>
    </div>
  );
}
