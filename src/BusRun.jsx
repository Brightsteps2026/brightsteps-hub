// The bus trip screen (Myri, 7 Nov 2026).
// Used on the bus phone (the "bus" account sees only this screen) and by the admin in School bus.
// Start a trip (morning or afternoon) -> the phone shares its location while this screen stays open,
// then tap each child On / Off. Parents get a phone notice for each tap and can follow the bus.
// Children whose parents said "not taking the bus" are shown apart, with no buttons.
// Own EN/FR switch (the driver may be French-speaking); opens in French.

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { getAttachmentUrl } from "./lib/attachments";
import { COLORS, chip, chipOn, primaryBtn, ghostBtn, pill } from "./ui/tokens";
const BusMap = lazy(() => import("./BusMap")); // Leaflet loads only when a map is shown
import { useSchoolLogo } from "./lib/schoolLogo";
import { minsToTime } from "./lib/busTime";
import { DriverProblemButton } from "./BusAlerts";

const T = {
  en: {
    title: "School bus", morning: "Morning · to school", afternoon: "Afternoon · home",
    start: "Start the trip", resume: "Share location again", end: "End the trip", ended: "Trip ended",
    sharing: "Sharing the bus location · keep this screen open", notSharing: "Location not shared from this phone",
    geoOff: "The phone did not share its location. Allow location for this site in the phone settings.",
    onM: "Picked up", offM: "At school", onA: "On the bus", offA: "Dropped home",
    allSchool: "Everyone on board is at school", onBoard: "On board", toPick: "To pick up", dropped: "Off the bus",
    skipping: "Not taking the bus today", undo: "Undo",
    markSkip: "Not taking the bus today", skipDay: "Not coming on the bus today (whole day)", skipMorning: "Morning only", skipAfternoon: "Not taking the bus this afternoon",
    confirmSkip: (n, what) => `${n}: ${what}? The parents will be told.`, map: "Map", call: "Call",
    endWarn: (n) => `${n} child${n === 1 ? " is" : "ren are"} still marked on the bus. End the trip anyway?`,
    signOut: "Sign out", notStarted: "Trip not started", liveAt: "Last position", none: "No children on the bus list.",
    confirmUndo: "Undo this tap? The family already got a notice.",
    next: "Next stop", nextNone: "No home saved for the next children: follow your usual order.",
    near: "Near this home", notNow: "Not now", away: "m away", usual: "usually",
    farHome: (n, d) => `Careful: you are ${d} from ${n}'s home. Drop ${n} off here anyway?`,
    noHome: (n) => `${n}'s home is not saved on the Hub. Is ${n} really at home? Tap OK only if ${n} is at home.`,
    noGps: (n) => `The phone does not know where the bus is. Is ${n} really at home? Tap OK only if ${n} is at home.`,
    doorWait: "Waiting at the door", doorStart: "Start 2 minutes", doorRemind: "I'm here, tell the parents",
    doorReminded: (t) => `Parents told at ${t}`, doorUp: "2 minutes are up. You can leave.",
    doorLeave: (n) => `Leaving without ${n}`, doorLeaveConfirm: (n) => `Leave without ${n}? The parents will be told the bus waited 2 minutes and has left.`,
    doorLeft: (t) => `Bus left at ${t} after waiting 2 minutes`, doorTooSoon: "Not yet: wait until the timer allows it.",
    sim: (t) => `Practice run: parents get no bus notices until ${t}.`
  },
  fr: {
    title: "Transport scolaire", morning: "Matin · vers l'école", afternoon: "Après-midi · retour",
    start: "Démarrer le trajet", resume: "Partager à nouveau la position", end: "Terminer le trajet", ended: "Trajet terminé",
    sharing: "Position du car partagée · gardez cet écran ouvert", notSharing: "Position non partagée depuis ce téléphone",
    geoOff: "Le téléphone n'a pas partagé sa position. Autorisez la localisation pour ce site dans les réglages.",
    onM: "Ramassé(e)", offM: "Arrivé(e) à l'école", onA: "Dans le car", offA: "Déposé(e)",
    allSchool: "Tous les élèves à bord sont à l'école", onBoard: "À bord", toPick: "À ramasser", dropped: "Descendus",
    skipping: "Ne prend pas le car aujourd'hui", undo: "Annuler",
    markSkip: "Ne prend pas le car aujourd'hui", skipDay: "Ne prend pas le car aujourd'hui (toute la journée)", skipMorning: "Matin seulement", skipAfternoon: "Ne prend pas le car cet après-midi",
    confirmSkip: (n, what) => `${n} : ${what} ? Les parents seront prévenus.`, map: "Carte", call: "Appeler",
    endWarn: (n) => `${n} enfant${n === 1 ? " est encore marqué" : "s sont encore marqués"} dans le car. Terminer quand même ?`,
    signOut: "Se déconnecter", notStarted: "Trajet pas encore démarré", liveAt: "Dernière position", none: "Aucun enfant sur la liste du car.",
    confirmUndo: "Annuler ce pointage ? La famille a déjà reçu une notification.",
    next: "Prochain arrêt", nextNone: "Pas de maison enregistrée pour les prochains enfants : suivez votre ordre habituel.",
    near: "Près de cette maison", notNow: "Pas maintenant", away: "m", usual: "d'habitude",
    farHome: (n, d) => `Attention : vous êtes à ${d} de la maison de ${n}. Déposer ${n} ici quand même ?`,
    noHome: (n) => `La maison de ${n} n'est pas enregistrée sur le Hub. ${n} est-il/elle bien chez lui/elle ? Appuyez sur OK seulement si ${n} est à la maison.`,
    noGps: (n) => `Le téléphone ne sait pas où est le car. ${n} est-il/elle bien chez lui/elle ? Appuyez sur OK seulement si ${n} est à la maison.`,
    doorWait: "Attente devant la porte", doorStart: "Lancer les 2 minutes", doorRemind: "Je suis là, prévenir les parents",
    doorReminded: (t) => `Parents prévenus à ${t}`, doorUp: "Les 2 minutes sont écoulées. Vous pouvez partir.",
    doorLeave: (n) => `Partir sans ${n}`, doorLeaveConfirm: (n) => `Partir sans ${n} ? Les parents seront prévenus que le car a attendu 2 minutes et qu'il est parti.`,
    doorLeft: (t) => `Car parti à ${t} après 2 minutes d'attente`, doorTooSoon: "Pas encore : attendez que le minuteur le permette.",
    sim: (t) => `Trajet d'essai : les parents ne reçoivent aucune notification du car avant ${t}.`
  }
};

const hm = (iso) => (iso ? new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "");
const homeUrl = (r) => (r.home_lat != null && r.home_lng != null ? `https://www.google.com/maps?q=${r.home_lat},${r.home_lng}` : r.home_link && /^https:\/\//i.test(r.home_link) ? r.home_link : null);
// Distance in metres between two points.
const metres = (a, b) => {
  const R = 6371000, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const NEAR_M = 200;   // big "tap now" card when the bus is this close to a home
const card = { background: "#fff", border: `1px solid ${COLORS.line}`, borderRadius: 14, padding: 14, marginBottom: 10 };

// The child's profile photo, so the driver can recognise each child. Initials when there is no photo.
function RiderPhoto({ path, name, size = 52 }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    setUrl(null);
    if (path) getAttachmentUrl(path).then((u) => { if (alive) setUrl(u); }).catch(() => {});
    return () => { alive = false; };
  }, [path]);
  const initials = (name || "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const box = { width: size, height: size, borderRadius: "50%", flex: "0 0 auto", objectFit: "cover", background: COLORS.surface2,
    display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: size * 0.36, color: COLORS.muted };
  return url ? <img src={url} alt="" style={box} /> : <div style={box}>{initials}</div>;
}

export default function BusRun({ standalone = false, helper = false, onSignOut }) {
  // Bus phone: French by default, with an FR/EN switch. Admin screen: always English (staff screens are English only).
  const [lang, setLang] = useState(() => { if (!standalone) return "en"; try { return localStorage.getItem("bs-bus-lang") || "fr"; } catch { return "fr"; } });
  const L = T[lang];
  const [trip, setTrip] = useState(() => (new Date().getHours() < 12 ? "morning" : "afternoon"));
  const [run, setRun] = useState(null);
  const [path, setPath] = useState([]);
  const [sharing, setSharing] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const watch = useRef(null);
  const lastSent = useRef(0);
  const lastPos = useRef(null);
  const wake = useRef(null);
  const [pos, setPos] = useState(null);          // for driver mode on the bus phone
  // child id -> time "Not now" was pressed; kept on the phone so a refresh does not bring the card back
  const [dismissed, setDismissedState] = useState(() => { try { return JSON.parse(sessionStorage.getItem("bs-bus-dismissed") || "{}"); } catch { return {}; } });
  const setDismissed = (v) => { setDismissedState(v); try { sessionStorage.setItem("bs-bus-dismissed", JSON.stringify(v)); } catch { /* not needed */ } };
  const [usual, setUsual] = useState({});
  const clockOffset = useRef(0);
  const [tick, setTick] = useState(0);
  const beeped = useRef(new Set());
  useEffect(() => {
    supabase.rpc("bus_usual_times").then(({ data }) => setUsual(Object.fromEntries((data || []).map((u) => [u.student_id, u]))));
  }, []);

  const switchLang = (l) => { setLang(l); try { localStorage.setItem("bs-bus-lang", l); } catch { /* not needed */ } };

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("bus_run_list", { p_trip: trip });
    if (error) { setMsg(error.message); return; }
    setRun(data);
    // Server clock, so the 2-minute countdown is the same on every phone (Myri, 17 Nov 2026)
    const sn = data?.riders?.[0]?.server_now;
    if (sn) clockOffset.current = Date.parse(sn) - Date.now();
    if (data?.trip?.id) {
      const p = await supabase.rpc("bus_trip_path", { p_trip_id: data.trip.id });
      setPath((p.data || []).map((x) => [x.lat, x.lng]));
    } else setPath([]);
  }, [trip]);

  useEffect(() => { setRun(null); load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  // Morning trip under way: refresh more often so the door countdown appears quickly
  const morningLive = trip === "morning" && run?.trip && !run.trip.ended_at;
  useEffect(() => {
    if (!morningLive) return undefined;
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [morningLive, load]);

  // Location sharing (rebuilt 13 Nov 2026, Myri: "the bus sometimes doesn't move on the map").
  // What was going wrong: when the bus page reloaded (screen off, tab restarted, a tap on the
  // Morning/Afternoon switch), sharing stopped and only came back if the driver tapped
  // "Share location again". Now:
  //  - the bus phone starts sharing by itself whenever a trip is open (no button to tap);
  //  - switching Morning/Afternoon no longer stops sharing for the open trip;
  //  - a watchdog restarts the GPS when the phone has given no position for 30 seconds,
  //    and again each time the screen comes back on;
  //  - very rough positions (phone-mast guesses, more than 150 m off) are ignored while good ones arrive.
  const shareTrip = useRef(null);   // trip id the phone is sending positions for
  const lastFix = useRef(0);        // time of the last good GPS position
  const onFix = useCallback((p) => {
    const { latitude: lat, longitude: lng, accuracy } = p.coords;
    const now = Date.now();
    if (accuracy > 150 && now - lastFix.current < 60000) return;   // rough guess while good positions are coming in
    lastFix.current = now;
    lastPos.current = { lat, lng };
    setPos({ lat, lng });
    setGeoError("");
    const tripId = shareTrip.current;
    if (!tripId || now - lastSent.current < 15000) return;   // every 15 seconds at most
    lastSent.current = now;
    // supabase.rpc() only sends the request once it is awaited or .then() is called
    supabase.rpc("bus_post_position", { p_trip_id: tripId, p_lat: lat, p_lng: lng })
      .then(({ error }) => { if (error) setMsg(error.message); });
    setPath((x) => [...x, [lat, lng]]);
  }, []);
  const onGeoError = useCallback((e) => { if (e?.code === 1) setGeoError(L.geoOff); }, [L]);   // 1 = permission refused
  const openWatch = useCallback(() => {
    if (!navigator.geolocation) return;
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    watch.current = navigator.geolocation.watchPosition(onFix, onGeoError, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    // Ask once straight away too, so the bus shows up without waiting for the watch
    navigator.geolocation.getCurrentPosition(onFix, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }, [onFix, onGeoError]);

  const stopSharing = useCallback(() => {
    if (watch.current != null) navigator.geolocation?.clearWatch(watch.current);
    watch.current = null;
    shareTrip.current = null;
    try { wake.current?.release(); } catch { /* ignore */ }
    wake.current = null;
    setSharing(false);
  }, []);
  useEffect(() => stopSharing, [stopSharing]);

  const startSharing = async (tripId) => {
    setGeoError("");
    if (!navigator.geolocation) { setGeoError(L.geoOff); return; }
    try { wake.current = await navigator.wakeLock?.request("screen"); } catch { /* screen lock not supported */ }
    shareTrip.current = tripId;
    lastSent.current = 0;
    openWatch();
    setSharing(true);
  };

  // Bus phone: share automatically as soon as an open trip is on screen (after a reload too).
  const openTripId = run?.trip && !run.trip.ended_at ? run.trip.id : null;
  useEffect(() => {
    if (standalone && openTripId && shareTrip.current !== openTripId) startSharing(openTripId);
  }, [standalone, openTripId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Watchdog: no position for 30 seconds -> restart the GPS.
  useEffect(() => {
    if (!sharing) return undefined;
    const id = setInterval(() => { if (Date.now() - lastFix.current > 30000) openWatch(); }, 10000);
    return () => clearInterval(id);
  }, [sharing, openWatch]);

  // Screen back on: take the screen lock again and restart the GPS (phones pause it when the screen is off).
  useEffect(() => {
    const again = async () => {
      if (!sharing || document.visibilityState !== "visible") return;
      try { wake.current = await navigator.wakeLock?.request("screen"); } catch { /* ignore */ }
      openWatch();
    };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [sharing, openWatch]);

  // Position to attach to an On/Off tap: the phone's own fix if recent, else the bus's last saved position if recent.
  const tapPos = () => {
    if (lastPos.current && Date.now() - lastFix.current < 60000) return lastPos.current;
    const t0 = run?.trip;
    if (t0?.last_lat != null && t0.last_at && Date.now() - new Date(t0.last_at).getTime() < 60000) return { lat: t0.last_lat, lng: t0.last_lng };
    return null;
  };

  const start = async () => {
    setBusy("start"); setMsg("");
    const { data: id, error } = await supabase.rpc("bus_start_trip", { p_trip: trip });
    setBusy("");
    if (error) { setMsg(error.message); return; }
    await startSharing(id);
    load();
  };

  const end = async () => {
    const still = (run?.riders || []).filter((r) => r.on_at && !r.off_at).length;
    if (!window.confirm(still ? L.endWarn(still) : `${L.end}?`)) return;
    await supabase.rpc("bus_end_trip", { p_trip_id: run.trip.id });
    stopSharing();
    load();
  };

  const mark = async (r, kind) => {
    const p = tapPos();
    // Afternoon drop-off: make the driver confirm when the bus is not at the child's home (Myri, 9 Nov 2026).
    if (trip === "afternoon" && kind === "off") {
      const name = (r.name || "").split(" ")[0];
      if (!p) { if (!window.confirm(L.noGps(name))) return; }
      else if (r.home_lat == null || r.home_lng == null) { if (!window.confirm(L.noHome(name))) return; }
      else {
        const d = metres(p, { lat: r.home_lat, lng: r.home_lng });
        if (d > 300 && !window.confirm(L.farHome(name, d >= 1000 ? `${(d / 1000).toFixed(1).replace(".", ",")} km` : `${Math.round(d)} m`))) return;
      }
    }
    setBusy(r.student_id + kind);
    const { error } = await supabase.rpc("bus_mark", { p_trip_id: run.trip.id, p_student: r.student_id, p_kind: kind, p_lat: p?.lat ?? null, p_lng: p?.lng ?? null });
    setBusy("");
    if (error) setMsg(error.message);
    load();
  };

  const unmark = async (r, kind) => {
    if (!window.confirm(L.confirmUndo)) return;
    await supabase.rpc("bus_unmark", { p_trip_id: run.trip.id, p_student: r.student_id, p_kind: kind });
    load();
  };

  // Admin only: mark a child as not taking the bus when the parent did not (Myri, 10 Nov 2026)
  // Whole day = both trips in one tap (Myri, 12 Nov 2026)
  const skipChild = async (r, which, label) => {
    if (!window.confirm(L.confirmSkip(r.name, label))) return;
    setBusy(r.student_id + "skip");
    const { error } = await supabase.rpc("bus_skip_set", { p_student: r.student_id, p_date: run.date, p_trip: which, p_note: null });
    setBusy("");
    if (error) setMsg(error.message);
    load();
  };
  const unskipChild = async (r) => {
    setBusy(r.student_id + "unskip");
    const { error } = await supabase.rpc("bus_skip_remove", { p_student: r.student_id, p_date: run.date, p_trip: trip });
    setBusy("");
    if (error) setMsg(error.message);
    load();
  };

  const allAtSchool = async () => {
    const list = (run?.riders || []).filter((r) => r.on_at && !r.off_at);
    const p = tapPos();
    if (!list.length || !window.confirm(`${L.allSchool} (${list.length})?`)) return;
    setBusy("all");
    for (const r of list) {
      // eslint-disable-next-line no-await-in-loop
      await supabase.rpc("bus_mark", { p_trip_id: run.trip.id, p_student: r.student_id, p_kind: "off", p_lat: p?.lat ?? null, p_lng: p?.lng ?? null });
    }
    setBusy("");
    load();
  };

  const riders = run?.riders || [];
  const isMorningTrip = trip === "morning";
  // The list follows the route (Myri, 9 Nov 2026): children still to pick up / drop off come first,
  // the closest home to the bus at the top; children already done go to the bottom.
  const here = pos || lastPos.current || (run?.trip?.last_lat != null ? { lat: run.trip.last_lat, lng: run.trip.last_lng } : null);
  const distTo = (r) => (here && r.home_lat != null && r.home_lng != null ? metres(here, { lat: r.home_lat, lng: r.home_lng }) : null);
  // Morning: 0 = to pick up, 1 = on board, 2 = at school. Afternoon: 0 = boarding at school, 1 = to drop off, 2 = dropped.
  const stage = (r) => (!r.on_at ? 0 : !r.off_at ? 1 : 2);
  const usualMin = (r) => { const u = usual[r.student_id]; return isMorningTrip ? (u?.morning_trips ? u.morning_on : null) : (u?.afternoon_trips ? u.afternoon_off : null); };
  const going = riders.filter((r) => !r.skip).map((r) => ({ ...r, dist: distTo(r) })).sort((a, b) => {
    if (stage(a) !== stage(b)) return stage(a) - stage(b);
    // Morning: follow the pickup order set by Myri (10 Nov 2026)
    // Afternoon: its own drop-off order (Myri, 19 Nov 2026: at Italia 2, Jeavis, Francesco, then Jayden and Enola);
    // falls back to the morning route in reverse when no afternoon order is set.
    if (isMorningTrip) { if (a.route_order != null && b.route_order != null) return a.route_order - b.route_order; }
    else {
      const pa = a.afternoon_order ?? (a.route_order != null ? 1000 - a.route_order : null);
      const pb = b.afternoon_order ?? (b.route_order != null ? 1000 - b.route_order : null);
      if (pa != null && pb != null) return pa - pb;
    }
    if (a.dist != null && b.dist != null) return a.dist - b.dist;
    if (a.dist != null) return -1;
    if (b.dist != null) return 1;
    const ua = usualMin(a), ub = usualMin(b);
    if (ua != null && ub != null) return ua - ub;
    return ua != null ? -1 : ub != null ? 1 : 0;
  });
  // The next stop: the closest child still to pick up (morning) or to drop off (afternoon).
  const nextStop = going.find((r) => stage(r) === (isMorningTrip ? 0 : 1)) || null;
  const skipping = riders.filter((r) => r.skip);
  const t = run?.trip;
  const live = t && !t.ended_at;
  const onBoard = going.filter((r) => r.on_at && !r.off_at).length;
  const toPick = going.filter((r) => !r.on_at).length;
  const dropped = going.filter((r) => r.off_at).length;
  const isMorning = trip === "morning";
  const homes = going.map((r) => ({ lat: r.home_lat, lng: r.home_lng, label: r.name, done: isMorning ? !!r.on_at : !!r.off_at }));
  // Driver mode (bus phone only, no assistant on board): the child whose home the bus is next to,
  // shown at the top with one big button, so the driver taps once while stopped.
  const nearest = (() => {
    if (!standalone || !live || !pos) return null;
    let best = null;
    going.forEach((r) => {
      if (r.home_lat == null || r.home_lng == null) return;
      const pending = isMorning ? !r.on_at : r.on_at && !r.off_at;
      if (!pending || (dismissed[r.student_id] && Date.now() - dismissed[r.student_id] < 5 * 60 * 1000)) return;
      const d = metres(pos, { lat: r.home_lat, lng: r.home_lng });
      // Morning: follow the pickup order (Myri, 18 Nov 2026). A child is not offered while an earlier
      // child on the route, still to pick up, lives near the bus (e.g. Mamitchi before Kai).
      if (isMorning && r.route_order != null && going.some((o) => o.student_id !== r.student_id && !o.on_at
          && o.route_order != null && o.route_order < r.route_order && o.home_lat != null && o.home_lng != null
          && metres(pos, { lat: o.home_lat, lng: o.home_lng }) <= 300)) return;
      if (d <= NEAR_M && (!best || d < best.d)) best = { r, d };
    });
    return best;
  })();
  // 2-minute rule at the door (Myri, 17 Nov 2026). Siblings share one countdown.
  const doorActive = isMorning && live ? going.filter((r) => r.door_started_at && !r.door_left_at && !r.on_at) : [];
  const doorGroup = doorActive.length
    ? (() => { const first = [...doorActive].sort((a, b) => Date.parse(a.door_started_at) - Date.parse(b.door_started_at))[0];
        return doorActive.filter((r) => Math.abs(Date.parse(r.door_started_at) - Date.parse(first.door_started_at)) < 5000); })()
    : [];
  const doorElapsed = doorGroup.length ? Math.max(0, (Date.now() + clockOffset.current - Date.parse(doorGroup[0].door_started_at)) / 1000) : 0;
  const doorNames = doorGroup.map((r) => (r.name || "").split(" ")[0]).join(lang === "fr" ? " et " : " and ");
  const doorKey = doorGroup.length ? doorGroup[0].student_id + doorGroup[0].door_started_at : "";
  void tick;
  const doorAction = async (fn, r) => {
    setBusy(r.student_id + fn);
    const { error } = await supabase.rpc(fn, { p_trip_id: run.trip.id, p_student: r.student_id });
    setBusy("");
    if (error) setMsg(/TOO_SOON/.test(error.message) ? L.doorTooSoon : error.message);
    load();
  };
  const busPos = sharing && lastPos.current ? lastPos.current : t?.last_lat != null ? { lat: t.last_lat, lng: t.last_lng } : null;

  useEffect(() => {
    if (!doorKey) return undefined;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [doorKey]);
  useEffect(() => {
    if (!doorKey || doorElapsed < 120 || beeped.current.has(doorKey)) return;
    beeped.current.add(doorKey);
    try { navigator.vibrate?.([400, 150, 400, 150, 400]); } catch { /* not supported */ }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach((at) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.25, ctx.currentTime + at); g.gain.setValueAtTime(0, ctx.currentTime + at + 0.25);
        o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.3);
      });
    } catch { /* no sound */ }
  }, [doorKey, doorElapsed]);

  const tile = (label, value) => (
    <div style={{ flex: "1 1 80px", background: COLORS.surface2, borderRadius: 10, padding: "8px 10px" }}>
      <div style={{ fontSize: 12, color: COLORS.muted }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{value}</div>
    </div>
  );

  // On the bus phone the children come first (the driver taps them); the map goes below the list.
  const mapCard = t && (
    <div style={card}>
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        {tile(L.toPick, toPick)}{tile(L.onBoard, onBoard)}{tile(L.dropped, dropped)}
      </div>
      <Suspense fallback={<div style={{ height: standalone ? 220 : 280 }} />}><BusMap bus={busPos} path={path} homes={homes} height={standalone ? 220 : 280} /></Suspense>
      {t.last_at && <p style={{ fontSize: 12, color: COLORS.muted, margin: "6px 0 0" }}>{L.liveAt}: {hm(t.last_at)}</p>}
    </div>
  );
  const distLabel = (d) => (d == null ? "" : d >= 1000 ? `${(d / 1000).toFixed(1).replace(".", ",")} km` : `${Math.round(d)} m`);

  return (
    <div style={{ padding: standalone ? "14px 14px 40px" : 0, maxWidth: 720, margin: "0 auto", fontFamily: "'Work Sans', system-ui, sans-serif", color: COLORS.ink }}>
      {standalone && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <SchoolLogoImg style={{ width: 34, height: 34, objectFit: "contain" }} />
          <strong style={{ fontSize: 17, color: COLORS.brand }}>{L.title}</strong>
          <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
            <button style={lang === "fr" ? chipOn : chip} onClick={() => switchLang("fr")}>FR</button>
            <button style={lang === "en" ? chipOn : chip} onClick={() => switchLang("en")}>EN</button>
            {onSignOut && <button style={chip} onClick={() => { stopSharing(); onSignOut(); }}>{L.signOut}</button>}
          </span>
        </div>
      )}

      {run?.parents_quiet_until && (
        <p style={{ ...card, background: "#FDF1D6", borderColor: "#F2D58E", fontSize: 15, fontWeight: 600, margin: "0 0 10px" }}>
          {L.sim(hm(run.parents_quiet_until))}
        </p>
      )}

      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        <button style={{ ...(isMorning ? chipOn : chip), flex: 1 }} onClick={() => setTrip("morning")}>{L.morning}</button>
        <button style={{ ...(!isMorning ? chipOn : chip), flex: 1 }} onClick={() => setTrip("afternoon")}>{L.afternoon}</button>
      </div>

      {/* Dec 2026: the driver tells the school about a problem; the transport coordinator alerts the families. */}
      {standalone && <DriverProblemButton trip={trip} lang={lang} />}

      {doorGroup.length > 0 && (() => {
        const left = Math.max(0, 120 - Math.floor(doorElapsed));
        const up = left === 0;
        const reminded = doorGroup.find((r) => r.door_reminded_at);
        const r0 = doorGroup[0];
        return (
          <div style={{ ...card, border: `3px solid ${up ? COLORS.bad : COLORS.warn}`, padding: 18, textAlign: "center" }}>
            <p style={{ margin: 0, fontSize: 13, color: COLORS.muted }}>{L.doorWait}</p>
            <p style={{ margin: "4px 0 0", fontSize: 26, fontWeight: 700, lineHeight: 1.15 }}>{doorNames}</p>
            <p style={{ margin: "6px 0 10px", fontSize: 56, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: up ? COLORS.bad : COLORS.ink }}>
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </p>
            {up && <p style={{ margin: "0 0 10px", fontSize: 18, fontWeight: 700, color: COLORS.bad }}>{L.doorUp}</p>}
            {doorGroup.map((r) => (
              <button key={r.student_id} style={{ ...primaryBtn, width: "100%", minHeight: 64, fontSize: 21, marginBottom: 8 }}
                disabled={busy === r.student_id + "on"} onClick={() => mark(r, "on")}>
                {L.onM} · {(r.name || "").split(" ")[0]}
              </button>
            ))}
            {reminded ? (
              <p style={{ margin: "4px 0 8px", fontSize: 14, color: COLORS.muted }}>{L.doorReminded(hm(reminded.door_reminded_at))}</p>
            ) : doorElapsed >= 60 ? (
              <button style={{ ...ghostBtn, width: "100%", minHeight: 56, fontSize: 18, fontWeight: 700, color: COLORS.warn, borderColor: COLORS.warn, marginBottom: 8 }}
                disabled={busy === r0.student_id + "bus_door_remind"} onClick={() => doorAction("bus_door_remind", r0)}>
                {L.doorRemind}
              </button>
            ) : null}
            {up && (
              <button style={{ ...primaryBtn, width: "100%", minHeight: 60, fontSize: 19, background: COLORS.bad }}
                disabled={busy === r0.student_id + "bus_door_leave"}
                onClick={() => { if (window.confirm(L.doorLeaveConfirm(doorNames))) doorAction("bus_door_leave", r0); }}>
                {L.doorLeave(doorNames)}
              </button>
            )}
          </div>
        );
      })()}

      {nearest && !doorGroup.some((g) => g.student_id === nearest.r.student_id) && (
        <div style={{ ...card, border: `3px solid ${COLORS.brand}`, padding: 18, textAlign: "center" }}>
          <p style={{ margin: 0, fontSize: 13, color: COLORS.muted }}>{L.near} · {Math.round(nearest.d)} {L.away}</p>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 8 }}><RiderPhoto path={nearest.r.photo_path} name={nearest.r.name} size={96} /></div>
          <p style={{ margin: "6px 0 2px", fontSize: 30, fontWeight: 700, lineHeight: 1.15 }}>{nearest.r.name}</p>
          <p style={{ margin: "0 0 14px", fontSize: 14, color: COLORS.muted }}>{nearest.r.grade}</p>
          <button
            style={{ ...primaryBtn, width: "100%", minHeight: 84, fontSize: 24, background: isMorning ? COLORS.brand : COLORS.ok }}
            disabled={busy === nearest.r.student_id + (isMorning ? "on" : "off")}
            onClick={() => mark(nearest.r, isMorning ? "on" : "off")}>
            {isMorning ? L.onM : L.offA}
          </button>
          <button style={{ ...ghostBtn, marginTop: 10 }} onClick={() => setDismissed({ ...dismissed, [nearest.r.student_id]: Date.now() })}>{L.notNow}</button>
        </div>
      )}

      <div style={card}>
        {!t || t.ended_at ? (
          <>
            <p style={{ margin: "0 0 10px", fontSize: 14, color: COLORS.muted }}>{t?.ended_at ? `${L.ended} · ${hm(t.ended_at)}` : L.notStarted}</p>
            <button style={{ ...primaryBtn, width: "100%", minHeight: 52, fontSize: 17 }} disabled={busy === "start"} onClick={start}>{L.start}</button>
          </>
        ) : (
          <>
            <p style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 600, color: sharing ? COLORS.ok : COLORS.warn }}>
              {sharing ? `● ${L.sharing}` : L.notSharing}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {!sharing && <button style={{ ...primaryBtn, flex: "1 1 180px" }} onClick={() => startSharing(t.id)}>{L.resume}</button>}
              <button style={{ ...ghostBtn, flex: "1 1 140px" }} onClick={end}>{L.end}</button>
            </div>
          </>
        )}
        {geoError && <p style={{ ...pill("bad"), display: "block", whiteSpace: "normal", marginTop: 10, padding: "8px 10px" }}>{geoError}</p>}
        {msg && <p style={{ fontSize: 13, color: COLORS.bad, margin: "8px 0 0" }}>{msg}</p>}
      </div>

      {!standalone && mapCard}

      {live && isMorning && onBoard > 0 && (
        <button style={{ ...primaryBtn, width: "100%", minHeight: 48, marginBottom: 10, background: COLORS.ok }} disabled={busy === "all"} onClick={allAtSchool}>
          {L.allSchool} ({onBoard})
        </button>
      )}

      {!riders.length && run && <div style={card}><p style={{ margin: 0, color: COLORS.muted }}>{L.none}</p></div>}

      {going.map((r) => {
        const url = homeUrl(r);
        const onLabel = isMorning ? L.onM : L.onA;
        const offLabel = isMorning ? L.offM : L.offA;
        const isNext = live && nextStop && nextStop.student_id === r.student_id;
        const pendingHere = stage(r) === (isMorning ? 0 : 1);
        return (
          <div key={r.student_id} style={{
            ...card,
            borderColor: isNext ? COLORS.brand : r.off_at ? COLORS.line : r.on_at ? COLORS.ok : COLORS.line,
            borderWidth: isNext ? 3 : 1,
            padding: isNext ? 18 : card.padding,
            background: r.off_at ? COLORS.surface2 : "#fff",
            boxShadow: isNext ? "0 4px 14px rgba(128,21,36,.18)" : "none"
          }}>
            {isNext && (
              <p style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 700, color: COLORS.brand, textTransform: "uppercase", letterSpacing: ".5px" }}>
                {L.next}{r.dist != null ? ` · ${distLabel(r.dist)}` : ""}
              </p>
            )}
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <RiderPhoto path={r.photo_path} name={r.name} size={isNext ? 76 : 52} />
              <div style={{ flex: 1 }}>
                <strong style={{ fontSize: isNext ? 28 : 16, lineHeight: 1.15 }}>{r.name}</strong>
                {!isNext && live && pendingHere && r.dist != null && <span style={{ fontSize: 13, color: COLORS.muted }}> · {distLabel(r.dist)}</span>}
                <div style={{ fontSize: 13, color: COLORS.muted }}>
                  {r.grade} · {r.zone}{r.home_note ? ` · ${r.home_note}` : ""}
                  {(() => {
                    const u = usual[r.student_id];
                    const m = isMorning ? (u?.morning_trips ? u.morning_on : null) : (u?.afternoon_trips ? u.afternoon_off : null);
                    return m != null ? ` · ${L.usual} ${minsToTime(m)}` : "";
                  })()}
                </div>
                <div style={{ fontSize: 13, marginTop: 2 }}>
                  {r.on_at && <span>{onLabel} {hm(r.on_at)}</span>}
                  {r.off_at && <span> · {offLabel} {hm(r.off_at)}</span>}
                </div>
              </div>
              <span style={{ display: "flex", gap: 6 }}>
                {url && <a href={url} target="_blank" rel="noopener noreferrer" style={{ ...chip, textDecoration: "none" }}>{L.map}</a>}
                {!standalone && !helper && r.phones?.[0] && <a href={`tel:${r.phones[0].replace(/\s/g, "")}`} style={{ ...chip, textDecoration: "none" }}>{L.call}</a>}
              </span>
            </div>
            {live && (
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                {!r.on_at && <button style={{ ...primaryBtn, flex: 1, minHeight: isNext ? 72 : 48, fontSize: isNext ? 22 : undefined }} disabled={busy === r.student_id + "on"} onClick={() => mark(r, "on")}>{onLabel}</button>}
                {r.on_at && !r.off_at && <button style={{ ...primaryBtn, flex: 1, minHeight: isNext ? 72 : 48, fontSize: isNext ? 22 : undefined, background: COLORS.ok }} disabled={busy === r.student_id + "off"} onClick={() => mark(r, "off")}>{offLabel}</button>}
                {(r.on_at || r.off_at) && <button style={{ ...ghostBtn, minHeight: 48 }} onClick={() => unmark(r, r.off_at ? "off" : "on")}>{L.undo}</button>}
                {isMorning && !r.on_at && !r.door_started_at && (
                  <button style={{ ...ghostBtn, minHeight: 48 }} disabled={busy === r.student_id + "bus_door_start"} onClick={() => doorAction("bus_door_start", r)}>{L.doorStart}</button>
                )}
              </div>
            )}
            {isMorning && r.door_left_at && <p style={{ margin: "8px 0 0", fontSize: 13, color: COLORS.bad }}>{L.doorLeft(hm(r.door_left_at))}</p>}
            {!standalone && !helper && !r.on_at && (
              isMorning ? (
                <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <button style={{ ...ghostBtn, flex: 2, minHeight: 40, fontSize: 14, fontWeight: 600, color: COLORS.bad, borderColor: COLORS.bad }} disabled={busy === r.student_id + "skip"} onClick={() => skipChild(r, "day", L.skipDay)}>{L.skipDay}</button>
                  <button style={{ ...ghostBtn, flex: 1, minHeight: 40, fontSize: 14 }} disabled={busy === r.student_id + "skip"} onClick={() => skipChild(r, "morning", L.skipMorning)}>{L.skipMorning}</button>
                </div>
              ) : (
                <button style={{ ...ghostBtn, marginTop: 10, width: "100%", minHeight: 40, fontSize: 14, fontWeight: 600, color: COLORS.bad, borderColor: COLORS.bad }} disabled={busy === r.student_id + "skip"} onClick={() => skipChild(r, "afternoon", L.skipAfternoon)}>{L.skipAfternoon}</button>
              )
            )}
          </div>
        );
      })}

      {standalone && mapCard}

      {skipping.length > 0 && (
        <div style={{ ...card, background: COLORS.surface2 }}>
          <p style={{ margin: "0 0 6px", fontWeight: 600 }}>{L.skipping} · {skipping.length}</p>
          {skipping.map((r) => (
            <p key={r.student_id} style={{ margin: "4px 0", fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ flex: 1 }}>{r.name} <span style={{ color: COLORS.muted }}>· {r.zone}{r.skip_note ? ` · ${r.skip_note}` : ""}</span></span>
              {!standalone && !helper && <button style={{ ...ghostBtn, fontSize: 13 }} disabled={busy === r.student_id + "unskip"} onClick={() => unskipChild(r)}>{L.undo}</button>}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

// The school logo uploaded in Settings.
function SchoolLogoImg({ style }) {
  const url = useSchoolLogo();
  return <img src={url} alt="" style={style} />;
}
