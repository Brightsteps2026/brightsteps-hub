import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useAuth } from "./LoginGate";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input } from "./ui/tokens";

// Bus alerts to families (Myri, 13 Dec 2026): instead of WhatsApp, the transport
// coordinator tells the families of the children on a trip about a delay, a breakdown
// or a canceled trip. Each family gets a phone alert, the Hub bell, the message in their
// "Transport" conversation (their reply goes to the coordinator) and an email.
// The coordinator is Ms Myriam for now; she can hand it to other staff below.
// Database: supabase/bus-family-alerts.sql. Staff screen: English only.

const DIRECTOR_ID = "c7938eac-08fb-4ac9-933d-0cb24d27082b";
const card = { ...cardToken, marginBottom: 12 };

const KINDS = [
  { id: "delay", label: "Delay" },
  { id: "breakdown", label: "Breakdown" },
  { id: "canceled", label: "No bus" },
  { id: "custom", label: "Write my own" }
];

// Ready-made messages, English then French. {m} = minutes late.
const TEMPLATES = {
  delay: {
    morning: ["The school bus is running about {m} minutes late this morning. Please keep your child ready: the bus is on its way.",
      "Le car scolaire a environ {m} minutes de retard ce matin. Merci de garder votre enfant prêt : le car est en route."],
    afternoon: ["The school bus is running about {m} minutes late this afternoon. Your child is safe on board with the driver.",
      "Le car scolaire a environ {m} minutes de retard cet après-midi. Votre enfant est en sécurité à bord avec le chauffeur."]
  },
  breakdown: {
    morning: ["The school bus has a mechanical problem this morning. We are arranging a solution and will update you very soon.",
      "Le car scolaire a un problème mécanique ce matin. Nous organisons une solution et nous vous tenons informés très vite."],
    afternoon: ["The school bus has a mechanical problem. The children are safe with the driver and we are arranging a solution. We will update you very soon.",
      "Le car scolaire a un problème mécanique. Les enfants sont en sécurité avec le chauffeur et nous organisons une solution. Nous vous tenons informés très vite."]
  },
  canceled: {
    morning: ["There is no school bus this morning. Please bring your child to school. We apologize for the inconvenience.",
      "Il n'y a pas de car scolaire ce matin. Merci d'amener votre enfant à l'école. Nous nous excusons pour ce désagrément."],
    afternoon: ["There is no school bus this afternoon. Please collect your child from school. We apologize for the inconvenience.",
      "Il n'y a pas de car scolaire cet après-midi. Merci de venir chercher votre enfant à l'école. Nous nous excusons pour ce désagrément."]
  },
  all_clear: {
    morning: ["Update: the school bus is back on its way. Thank you for your patience.",
      "Mise à jour : le car scolaire a repris sa route. Merci pour votre patience."],
    afternoon: ["Update: the school bus is back on its way. Thank you for your patience.",
      "Mise à jour : le car scolaire a repris sa route. Merci pour votre patience."]
  }
};
const fill = (kind, trip, mins) => {
  const t = TEMPLATES[kind]?.[trip];
  return t ? t.map((x) => x.replace("{m}", String(mins))) : ["", ""];
};
const hm = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "");
const KIND_NAMES = { delay: "Delay", breakdown: "Breakdown", canceled: "No bus", custom: "Message", all_clear: "All clear", accident: "Accident", other: "Problem" };

// Is the signed-in person a transport coordinator (or the Director)?
export function useTransportCoordinator(profile) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!profile?.id) { setOk(false); return; }
    let live = true;
    supabase.rpc("hub_is_transport_coord").then(({ data }) => { if (live) setOk(!!data); });
    return () => { live = false; };
  }, [profile?.id]);
  return ok;
}

export function BusAlertCard() {
  const { profile } = useAuth();
  const isCoord = useTransportCoordinator(profile);
  const [open, setOpen] = useState(false);
  const [trip, setTrip] = useState(() => (new Date().getHours() < 12 ? "morning" : "afternoon"));
  const [kind, setKind] = useState("delay");
  const [mins, setMins] = useState(20);
  const [en, setEn] = useState("");
  const [fr, setFr] = useState("");
  const [edited, setEdited] = useState(false);
  const [targets, setTargets] = useState([]);
  const [picked, setPicked] = useState({});
  const [today, setToday] = useState({ alerts: [], reports: [] });
  const [reportId, setReportId] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [translating, setTranslating] = useState(false);

  const loadToday = useCallback(() => {
    supabase.rpc("bus_alert_today").then(({ data }) => { if (data) setToday({ alerts: data.alerts || [], reports: data.reports || [] }); });
  }, []);
  useEffect(() => {
    if (!isCoord) return;
    loadToday();
    const t = setInterval(loadToday, 30000);
    return () => clearInterval(t);
  }, [isCoord, loadToday]);

  // Children on the chosen trip (in route order); those on the trip today are ticked.
  useEffect(() => {
    if (!isCoord || !open) return;
    supabase.rpc("bus_alert_targets", { p_trip: trip }).then(({ data, error }) => {
      if (error) { setStatus(error.message); return; }
      setTargets(data || []);
      if (!replyTo) setPicked(Object.fromEntries((data || []).map((r) => [r.student_id, r.on_trip])));
    });
  }, [isCoord, open, trip, replyTo]);

  // Ready-made text follows the choices until the coordinator types in the boxes.
  useEffect(() => {
    if (edited || kind === "custom") return;
    const [e, f] = fill(replyTo ? "all_clear" : kind, trip, mins);
    setEn(e); setFr(f);
  }, [kind, trip, mins, edited, replyTo]);

  // Families: siblings share their parents, so they get one message.
  const families = useMemo(() => {
    const m = new Map();
    targets.forEach((r) => {
      const f = m.get(r.family) || { key: r.family, kids: [] };
      f.kids.push(r);
      m.set(r.family, f);
    });
    return [...m.values()];
  }, [targets]);
  const chosenIds = targets.filter((r) => picked[r.student_id]).map((r) => r.student_id);
  const chosenFamilies = families.filter((f) => f.kids.some((k) => picked[k.student_id])).length;
  const openReports = (today.reports || []).filter((r) => !r.handled_at);

  if (!isCoord) return null;

  const start = (opts = {}) => {
    setOpen(true); setStatus(""); setEdited(false);
    setReplyTo(opts.replyTo || null);
    setReportId(opts.reportId || null);
    if (opts.trip) setTrip(opts.trip);
    setKind(opts.kind || "delay");
    if (opts.students) setPicked(Object.fromEntries(opts.students.map((id) => [id, true])));
  };

  const translate = async () => {
    if (!en.trim() || translating) return;
    setTranslating(true);
    const { data, error } = await supabase.functions.invoke("suggest-comment", { body: { kind: "translate", fields: { text: en.trim() } } });
    setTranslating(false);
    if (error || data?.error) { setStatus("Couldn't translate. Please write the French yourself."); return; }
    setFr(data?.fr?.text || "");
  };

  const send = async () => {
    if (busy) return;
    if (!en.trim() || !fr.trim()) { setStatus("Write the message in English and in French first."); return; }
    if (!chosenIds.length) { setStatus("Tick at least one family."); return; }
    if (!window.confirm(`Send this to ${chosenFamilies} famil${chosenFamilies === 1 ? "y" : "ies"} now? They get a phone alert straight away.`)) return;
    setBusy(true); setStatus("");
    const { data, error } = await supabase.rpc("bus_alert_send", {
      p_trip: trip, p_kind: replyTo ? "all_clear" : kind, p_en: en.trim(), p_fr: fr.trim(),
      p_students: chosenIds, p_reply_to: replyTo, p_report: reportId
    });
    if (error) { setBusy(false); setStatus(error.message); return; }
    // Email "you have a new message" to each family (the phone alert is already sent).
    await Promise.allSettled((data?.message_ids || []).map((id) =>
      supabase.functions.invoke("notify-message", { body: { messageId: id } })));
    setBusy(false);
    setOpen(false); setReplyTo(null); setReportId(null); setEdited(false);
    setStatus(`Sent to ${data?.families || 0} famil${data?.families === 1 ? "y" : "ies"} at ${hm(new Date().toISOString())}.`);
    loadToday();
  };

  const lastProblem = (today.alerts || []).find((a) => a.kind !== "all_clear" && a.kind !== "custom");
  const cleared = lastProblem && (today.alerts || []).some((a) => a.reply_to === lastProblem.id);

  return (
    <div style={{ ...card, borderColor: openReports.length ? COLORS.bad : COLORS.line }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <p style={{ margin: 0, fontWeight: 600, flex: 1 }}>Alert bus families</p>
        {!open && <button style={primaryBtn} onClick={() => start()}>New alert</button>}
      </div>
      <p style={{ margin: "4px 0 0", fontSize: 13, color: COLORS.muted }}>
        For a delay or a problem on the road. Parents get a phone alert, and their reply comes to the Transport conversation.
      </p>

      {openReports.map((r) => (
        <div key={r.id} style={{ marginTop: 10, padding: "10px 12px", borderRadius: 10, background: COLORS.badBg, color: COLORS.bad, fontSize: 14 }}>
          <strong>Driver reported: {KIND_NAMES[r.kind] || "Problem"}</strong> · {r.trip} trip · {hm(r.created_at)}
          {r.note ? <span style={{ display: "block" }}>{r.note}</span> : null}
          <button style={{ ...ghostBtn, marginTop: 8 }} onClick={() => start({ trip: r.trip, kind: r.kind === "delay" ? "delay" : r.kind === "breakdown" || r.kind === "accident" ? "breakdown" : "custom", reportId: r.id })}>
            Alert the families
          </button>
        </div>
      ))}

      {open && (
        <div style={{ marginTop: 12 }}>
          {replyTo ? (
            <p style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 600 }}>All clear, to the same families</p>
          ) : (
            <>
              <p style={{ margin: "0 0 6px", fontSize: 13, color: COLORS.muted }}>Trip</p>
              <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                <button style={{ ...(trip === "morning" ? chipOn : chip), flex: 1 }} onClick={() => { setTrip("morning"); setEdited(false); }}>Morning</button>
                <button style={{ ...(trip === "afternoon" ? chipOn : chip), flex: 1 }} onClick={() => { setTrip("afternoon"); setEdited(false); }}>Afternoon</button>
              </div>
              <p style={{ margin: "0 0 6px", fontSize: 13, color: COLORS.muted }}>What's happening</p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                {KINDS.map((k) => (
                  <button key={k.id} style={kind === k.id ? chipOn : chip}
                    onClick={() => { setKind(k.id); setEdited(false); if (k.id === "custom") { setEn(""); setFr(""); } }}>{k.label}</button>
                ))}
              </div>
              {kind === "delay" && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, fontSize: 14 }}>
                  About
                  <input type="number" min="5" max="180" step="5" value={mins} onChange={(e) => setMins(Math.max(1, Math.round(Number(e.target.value) || 0)))} style={{ ...input, width: 80, margin: 0 }} />
                  minutes late
                </div>
              )}
            </>
          )}

          <p style={{ margin: "0 0 6px", fontSize: 13, color: COLORS.muted }}>Families ({chosenFamilies})</p>
          <div style={{ border: `1px solid ${COLORS.line}`, borderRadius: 10, padding: "6px 10px", marginBottom: 10, maxHeight: 240, overflowY: "auto" }}>
            {families.length === 0 && <p style={{ margin: 4, fontSize: 13, color: COLORS.muted }}>No children on the bus list.</p>}
            {families.map((f) => {
              const on = f.kids.some((k) => picked[k.student_id]);
              const away = f.kids.every((k) => !k.on_trip);
              return (
                <label key={f.key} style={{ display: "flex", gap: 8, alignItems: "center", padding: "5px 0", fontSize: 14, color: away ? COLORS.muted : COLORS.ink }}>
                  <input type="checkbox" checked={on}
                    onChange={(e) => setPicked((p) => ({ ...p, ...Object.fromEntries(f.kids.map((k) => [k.student_id, e.target.checked])) }))} />
                  {f.kids.map((k) => k.first_name).join(", ")}
                  {away && <span style={{ fontSize: 12 }}>(not on the bus today)</span>}
                </label>
              );
            })}
          </div>

          <p style={{ margin: "0 0 6px", fontSize: 13, color: COLORS.muted }}>English</p>
          <textarea value={en} onChange={(e) => { setEn(e.target.value); setEdited(true); }} rows={3}
            placeholder="Type the message for parents." style={{ ...input, width: "100%", resize: "vertical", margin: "0 0 8px" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 6px" }}>
            <p style={{ margin: 0, fontSize: 13, color: COLORS.muted, flex: 1 }}>French</p>
            {(kind === "custom" || edited) && (
              <button style={{ ...ghostBtn, fontSize: 13, padding: "4px 10px" }} onClick={translate} disabled={translating}>
                {translating ? "Translating…" : "Translate to French"}
              </button>
            )}
          </div>
          <textarea value={fr} onChange={(e) => { setFr(e.target.value); setEdited(true); }} rows={3}
            style={{ ...input, width: "100%", resize: "vertical", margin: "0 0 8px" }} />

          <p style={{ margin: "0 0 10px", fontSize: 12, color: COLORS.muted }}>
            Phone alert with sound, Hub bell and email. Parents can reply in their Transport conversation.
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...primaryBtn, flex: 1 }} onClick={send} disabled={busy}>
              {busy ? "Sending…" : `Send to ${chosenFamilies} famil${chosenFamilies === 1 ? "y" : "ies"}`}
            </button>
            <button style={ghostBtn} onClick={() => { setOpen(false); setReplyTo(null); setReportId(null); setStatus(""); }}>Cancel</button>
          </div>
        </div>
      )}

      {status && <p style={{ margin: "10px 0 0", fontSize: 13, color: /Sent to/.test(status) ? COLORS.ok : COLORS.bad }}>{status}</p>}

      {(today.alerts || []).length > 0 && (
        <div style={{ borderTop: `1px solid ${COLORS.line}`, marginTop: 12, paddingTop: 8 }}>
          <p style={{ margin: "0 0 4px", fontSize: 13, fontWeight: 600 }}>Sent today</p>
          {today.alerts.map((a) => (
            <div key={a.id} style={{ fontSize: 13, padding: "6px 0", borderBottom: `1px solid ${COLORS.line}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span><strong>{hm(a.sent_at)}</strong> · {KIND_NAMES[a.kind]} · {a.trip}</span>
                <span style={{ color: a.seen >= a.parents && a.parents > 0 ? COLORS.ok : COLORS.muted }}>{a.seen} of {a.parents} parents seen</span>
              </div>
              <span style={{ color: COLORS.muted }}>{a.body_en}</span>
            </div>
          ))}
          {lastProblem && !cleared && !open && (
            <button style={{ ...ghostBtn, width: "100%", marginTop: 10 }}
              onClick={() => start({ replyTo: lastProblem.id, trip: lastProblem.trip, kind: "all_clear", students: lastProblem.student_ids })}>
              All clear: tell the same families
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Director only: who is the transport coordinator.
export function TransportCoordinatorCard() {
  const { profile } = useAuth();
  const isDirector = profile?.id === DIRECTOR_ID;
  const [coords, setCoords] = useState([]);
  const [staff, setStaff] = useState([]);
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState({});
  const [msg, setMsg] = useState("");
  const load = useCallback(() => {
    supabase.rpc("bus_coordinators").then(({ data }) => setCoords(data || []));
  }, []);
  useEffect(() => { if (isDirector) load(); }, [isDirector, load]);
  if (!isDirector) return null;

  const edit = async () => {
    const { data } = await supabase.rpc("hub_staff_people");
    setStaff([{ id: DIRECTOR_ID, name: "Ms Myriam (you)" }, ...(data || [])]);
    setPicked(Object.fromEntries(coords.map((c) => [c.id, true])));
    setEditing(true); setMsg("");
  };
  const save = async () => {
    const ids = Object.keys(picked).filter((k) => picked[k]);
    const { error } = await supabase.rpc("bus_set_coordinators", { p_ids: ids });
    if (error) { setMsg(error.message); return; }
    setEditing(false); load();
  };

  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <p style={{ margin: 0, fontWeight: 600, flex: 1 }}>Transport coordinator</p>
        {!editing && <button style={ghostBtn} onClick={edit}>Change</button>}
      </div>
      {!editing ? (
        <p style={{ margin: "4px 0 0", fontSize: 14 }}>
          {coords.map((c) => c.name).join(", ") || "Ms Myriam"}
          <span style={{ display: "block", fontSize: 12, color: COLORS.muted }}>
            Sends bus alerts, gets the driver's problem reports and answers parents in the Transport conversations. You can always read them too.
          </span>
        </p>
      ) : (
        <div style={{ marginTop: 8 }}>
          {staff.map((p) => (
            <label key={p.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "4px 0", fontSize: 14 }}>
              <input type="checkbox" checked={!!picked[p.id]} onChange={(e) => setPicked((m) => ({ ...m, [p.id]: e.target.checked }))} />
              {p.name}
            </label>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button style={primaryBtn} onClick={save}>Save</button>
            <button style={ghostBtn} onClick={() => setEditing(false)}>Cancel</button>
          </div>
          {msg && <p style={{ margin: "8px 0 0", fontSize: 13, color: COLORS.bad }}>{msg}</p>}
        </div>
      )}
    </div>
  );
}

// Bus phone (driver): report a problem. It alerts the transport coordinator only.
const DT = {
  fr: { open: "Signaler un problème", title: "Quel problème ?", delay: "Retard", breakdown: "Panne", accident: "Accident", other: "Autre",
    note: "Précisez si besoin (facultatif)", send: "Prévenir l'école", cancel: "Annuler", sent: (t) => `L'école est prévenue (${t}). Elle informe les parents.`,
    confirm: "Prévenir l'école maintenant ?" },
  en: { open: "Report a problem", title: "What's the problem?", delay: "Delay", breakdown: "Breakdown", accident: "Accident", other: "Other",
    note: "Details if needed (optional)", send: "Tell the school", cancel: "Cancel", sent: (t) => `The school has been told (${t}). It will inform the parents.`,
    confirm: "Tell the school now?" }
};

export function DriverProblemButton({ trip, lang = "fr" }) {
  const L = DT[lang] || DT.fr;
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [err, setErr] = useState("");
  const send = async () => {
    if (!kind || busy) return;
    if (!window.confirm(L.confirm)) return;
    setBusy(true); setErr("");
    const { error } = await supabase.rpc("bus_problem_report", { p_trip: trip, p_kind: kind, p_note: note.trim() || null });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    setDone(L.sent(hm(new Date().toISOString())));
    setOpen(false); setKind(null); setNote("");
  };
  return (
    <div style={{ marginBottom: 10 }}>
      {!open ? (
        <button style={{ ...ghostBtn, width: "100%", borderColor: "#F09595", color: COLORS.bad, fontWeight: 600 }} onClick={() => { setOpen(true); setDone(""); }}>
          {L.open}
        </button>
      ) : (
        <div style={{ background: "#fff", border: `1px solid #F09595`, borderRadius: 14, padding: 14 }}>
          <p style={{ margin: "0 0 8px", fontWeight: 600 }}>{L.title}</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
            {["delay", "breakdown", "accident", "other"].map((k) => (
              <button key={k} style={{ ...(kind === k ? chipOn : chip), padding: "12px 8px", fontSize: 15 }} onClick={() => setKind(k)}>{L[k]}</button>
            ))}
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L.note} style={{ ...input, width: "100%", margin: "0 0 10px" }} />
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...primaryBtn, flex: 1 }} disabled={!kind || busy} onClick={send}>{L.send}</button>
            <button style={ghostBtn} onClick={() => { setOpen(false); setKind(null); }}>{L.cancel}</button>
          </div>
          {err && <p style={{ margin: "8px 0 0", fontSize: 13, color: COLORS.bad }}>{err}</p>}
        </div>
      )}
      {done && <p style={{ margin: "8px 0 0", fontSize: 14, color: COLORS.ok, fontWeight: 600 }}>{done}</p>}
    </div>
  );
}
