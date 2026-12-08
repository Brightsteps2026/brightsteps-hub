import { useState } from "react";
import { supabase } from "../lib/supabaseClient";

// Whole-class message (Myri, 8 Dec 2026). Staff screen, English only.
// A teacher writes once; the message goes into each child's Parents thread for
// that class (public.send_class_message checks the teacher teaches the class).
// Each family gets a bell notice, a phone notification and an email, and replies
// privately in their own thread. The Director sees every message, as usual.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default function ClassMessage({ grades, countFor, onClose, onSent }) {
  const [grade, setGrade] = useState(grades.length === 1 ? grades[0] : "");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  if (grades.length === 0) {
    return (
      <div style={box}>
        <p style={{ margin: 0, fontSize: 14 }}>No class is assigned to your account yet. Please ask the school office.</p>
      </div>
    );
  }

  const send = async () => {
    const body = text.trim();
    if (!grade || !body || busy) return;
    const n = countFor(grade);
    if (!window.confirm(`Send this message to the parents of all ${n} students in ${grade}?`)) return;
    setBusy(true); setError(""); setDone("");
    const { data: rows, error: e } = await supabase.rpc("send_class_message", { p_grade: grade, p_body: body });
    if (e) {
      setBusy(false);
      setError(e.message.includes("own classes") ? "You can only message your own classes." : `The message wasn't sent. ${e.message}`);
      return;
    }
    setText("");
    setDone(`Sent to the families of ${rows?.length || 0} students in ${grade}. Emails are going out now.`);
    window.dispatchEvent(new Event("bs-messages-changed"));
    onSent?.();
    // One email per family thread, one after the other (the email service limits bursts).
    for (const r of rows || []) {
      try { await supabase.functions.invoke("notify-message", { body: { studentId: r.student_id, messageId: r.id } }); } catch (err) { /* the bell and phone notice are already sent */ }
      await sleep(600);
    }
    setBusy(false);
    setDone(`Sent to the families of ${rows?.length || 0} students in ${grade}.`);
  };

  return (
    <div style={box}>
      <p style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>Message the whole class</p>
      <p style={{ margin: "0 0 10px", fontSize: 13, color: "#6B7578" }}>
        Each family gets it in their own Parents thread, with a notification and an email. Replies are private: other parents never see them.
      </p>
      <div className="bsf-chiprow" style={{ marginBottom: 10 }}>
        {grades.map((g) => (
          <button key={g} type="button" className={`bsf-chip ${grade === g ? "active" : ""}`} onClick={() => setGrade(g)}>
            {g} ({countFor(g)})
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        maxLength={4000}
        placeholder={grade ? `Write to all ${grade} parents. English first, then French.` : "Choose a class first"}
        disabled={!grade || busy}
        style={{ width: "100%", boxSizing: "border-box", border: "1px solid var(--line)", borderRadius: 10, padding: 10, fontSize: 14, fontFamily: "inherit", resize: "vertical" }}
      />
      {error && <p className="bsf-formerror" style={{ margin: "8px 0 0" }}>{error}</p>}
      {done && <p style={{ margin: "8px 0 0", fontSize: 14, color: "#2E7D4F" }}>{done}</p>}
      <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
        <button type="button" className="bsf-btn" onClick={send} disabled={!grade || !text.trim() || busy}>
          {busy ? "Sending…" : grade ? `Send to ${grade}` : "Send"}
        </button>
        <button type="button" className="bsf-textbtn" onClick={onClose} disabled={busy}>Close</button>
      </div>
    </div>
  );
}

const box = { background: "#F6F6F8", border: "1px solid var(--line)", borderRadius: 10, padding: 12, marginBottom: 12 };
