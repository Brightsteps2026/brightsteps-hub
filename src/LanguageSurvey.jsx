import { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useLanguage } from "./lib/i18n";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";

// Family check-in (Myri, 13 Dec 2026): language questionnaire per child (named) + two anonymous parts,
// opinion on the Language Policy and opinion of the school (recommend 0-10, best, improve). Tables: supabase/family-checkin.sql.
// Anonymous parts store no parent id; names only when a parent volunteers (review group / contact to recommend).
// First version: language questionnaire + policy feedback.
// Evidence for the Language Policy (accreditation item pol1lang). Tables and rules: supabase/language-survey.sql.
// Parent card on the Dashboard while the questionnaire is open (EN/FR toggle).
// Office view on the Accreditation page (English only). Feedback is shown without names,
// except parents who offer to join the review group.

const card = { ...cardToken, marginBottom: 12 };

// Stored in English so answers can be counted; shown in the family's language.
const LANGS = [
  { id: "English", fr: "Anglais" },
  { id: "French", fr: "Français" },
  { id: "Dioula", fr: "Dioula" },
  { id: "Baoulé", fr: "Baoulé" },
  { id: "Bété", fr: "Bété" },
  { id: "Agni", fr: "Agni" },
  { id: "Sénoufo", fr: "Sénoufo" },
  { id: "Arabic", fr: "Arabe" },
  { id: "Spanish", fr: "Espagnol" }
];
const langName = (id, lang) => (lang === "fr" ? LANGS.find((l) => l.id === id)?.fr || id : id);

const TXT = {
  en: {
    title: "Family check-in",
    intro: (d) => `About 8 minutes, in three short parts${d ? `. Please answer by ${d}` : ""}. Thank you!`,
    part1: "1. Your child's languages",
    part1Intro: "This part is about each child, so the teachers can use it. Your answers help them support your child's languages.",
    part2: "2. Our Language Policy",
    part3: "3. Your opinion of BrightSteps",
    anonBox: "Parts 2 and 3 are anonymous. The school sees the answers without any name, so please answer honestly. You can answer each part once.",
    score: "How likely are you to recommend BrightSteps to a friend or family member?",
    scoreLow: "Not at all likely",
    scoreHigh: "Very likely",
    best: "What do we do best? (choose up to 2)",
    improve: "What should we improve first? (choose up to 2)",
    upTo2: "You can choose up to 2.",
    comment: "Anything you would like to add? (optional)",
    contact: "I am happy to recommend BrightSteps. The school may contact me about this.",
    contactNote: "If you tick this, the school sees your name, but never your answers above.",
    sendSchool: "Send my opinion",
    needScore: "Please choose a number from 0 to 10.",
    topics: {
      teachers: "Teachers and the care for my child", learning: "What my child learns", english: "English", french: "French",
      communication: "Communication with families", wellbeing: "Safety and well-being", activities: "Activities (sport, swimming, art, music)",
      canteen: "Canteen", bus: "School bus", facilities: "Classrooms and facilities", value: "Value for the fees"
    },
    first: (n) => `${n}'s first language (the language learned first)`,
    home: "Languages spoken at home",
    who: "Who speaks which language at home? (optional, e.g. Mum: Baoulé, Dad: French)",
    rw: (n) => `Languages ${n} can read or write`,
    prev: "Languages of previous schools (leave empty if BrightSteps is the first school)",
    fr: (n) => `${n}'s French`,
    frOpts: { none: "Not yet", some: "A few words", comfortable: "Comfortable", home: "Spoken at home" },
    read: "I would be happy to come and read a story in our language in class.",
    note: "Anything else we should know? (optional)",
    other: "Other language",
    add: "Add",
    pickOne: "Choose one",
    start: "Answer",
    change: "Change answers",
    done: "Thank you, answered",
    save: "Save",
    saving: "Saving…",
    cancel: "Cancel",
    needFirst: "Please choose the first language.",
    thanks: "Thank you. Your answers are saved.",
    policyTitle: "Our Language Policy in short",
    policy: [
      "English is the language of learning at BrightSteps. Students who are still learning English get extra support in class.",
      "French is taught as a second language from PreK, at two levels: one for beginners and one for children who already speak French.",
      "We value every family's home language. Keep speaking and reading it with your child: it helps them learn English and French too.",
      "Students read through Epic, our digital library, and the reading corner in each classroom, in English and French.",
      "Messages and report cards for families come in English and French."
    ],
    fits: "Does this match what you want for your child?",
    fitsOpts: { yes: "Yes", mostly: "Mostly", no: "No" },
    missing: "Is anything missing, or would you change something? (optional)",
    join: "I would like to join the small group of parents and teachers who review this policy.",
    anon: "If you tick this, the school sees your name, but never your answers above.",
    sendFb: "Send my opinion",
    fbThanks: "Thank you, your opinion was sent."
  },
  fr: {
    title: "Questionnaire des familles",
    intro: (d) => `Environ 8 minutes, en trois petites parties${d ? `. Merci de répondre avant le ${d}` : ""}. Merci !`,
    part1: "1. Les langues de votre enfant",
    part1Intro: "Cette partie concerne chaque enfant, pour que les enseignants puissent l'utiliser. Vos réponses les aident à accompagner les langues de votre enfant.",
    part2: "2. Notre politique linguistique",
    part3: "3. Votre avis sur BrightSteps",
    anonBox: "Les parties 2 et 3 sont anonymes. L'école voit les réponses sans aucun nom : n'hésitez pas à répondre franchement. Vous pouvez répondre une fois à chaque partie.",
    score: "Quelle est la probabilité que vous recommandiez BrightSteps à un ami ou à un proche ?",
    scoreLow: "Pas du tout probable",
    scoreHigh: "Très probable",
    best: "Qu'est-ce que nous faisons le mieux ? (2 choix maximum)",
    improve: "Que devrions-nous améliorer en premier ? (2 choix maximum)",
    upTo2: "Vous pouvez choisir 2 réponses maximum.",
    comment: "Autre chose à ajouter ? (facultatif)",
    contact: "Je suis heureux de recommander BrightSteps. L'école peut me contacter à ce sujet.",
    contactNote: "Si vous cochez cette case, l'école voit votre nom, mais jamais vos réponses ci-dessus.",
    sendSchool: "Envoyer mon avis",
    needScore: "Merci de choisir un chiffre de 0 à 10.",
    topics: {
      teachers: "Les enseignants et l'attention portée à mon enfant", learning: "Ce que mon enfant apprend", english: "L'anglais", french: "Le français",
      communication: "La communication avec les familles", wellbeing: "La sécurité et le bien-être", activities: "Les activités (sport, natation, arts, musique)",
      canteen: "La cantine", bus: "Le transport scolaire", facilities: "Les salles de classe et les locaux", value: "Le rapport qualité-prix"
    },
    first: (n) => `Première langue de ${n} (la langue apprise en premier)`,
    home: "Langues parlées à la maison",
    who: "Qui parle quelle langue à la maison ? (facultatif, ex. maman : baoulé, papa : français)",
    rw: (n) => `Langues que ${n} sait lire ou écrire`,
    prev: "Langues des écoles précédentes (laisser vide si BrightSteps est sa première école)",
    fr: (n) => `Le français de ${n}`,
    frOpts: { none: "Pas encore", some: "Quelques mots", comfortable: "À l'aise", home: "Parlé à la maison" },
    read: "Je serais heureux de venir lire une histoire dans notre langue en classe.",
    note: "Autre chose à nous dire ? (facultatif)",
    other: "Autre langue",
    add: "Ajouter",
    pickOne: "Choisissez une langue",
    start: "Répondre",
    change: "Modifier les réponses",
    done: "Merci, réponse envoyée",
    save: "Enregistrer",
    saving: "Enregistrement…",
    cancel: "Annuler",
    needFirst: "Merci de choisir la première langue.",
    thanks: "Merci. Vos réponses sont enregistrées.",
    policyTitle: "Notre politique linguistique en bref",
    policy: [
      "L'anglais est la langue d'apprentissage à BrightSteps. Les élèves qui apprennent encore l'anglais reçoivent un soutien supplémentaire en classe.",
      "Le français est enseigné comme deuxième langue dès la PreK, à deux niveaux : un pour les débutants et un pour les enfants qui parlent déjà français.",
      "Nous valorisons la langue de chaque famille. Continuez à la parler et à la lire avec votre enfant : cela l'aide aussi à apprendre l'anglais et le français.",
      "Les élèves lisent avec Epic, notre bibliothèque numérique, et dans le coin lecture de chaque classe, en anglais et en français.",
      "Les messages et les bulletins pour les familles sont envoyés en anglais et en français."
    ],
    fits: "Cela correspond-il à ce que vous souhaitez pour votre enfant ?",
    fitsOpts: { yes: "Oui", mostly: "En grande partie", no: "Non" },
    missing: "Manque-t-il quelque chose, ou changeriez-vous quelque chose ? (facultatif)",
    join: "J'aimerais faire partie du petit groupe de parents et d'enseignants qui relit cette politique.",
    anon: "Si vous cochez cette case, l'école voit votre nom, mais jamais vos réponses ci-dessus.",
    sendFb: "Envoyer mon avis",
    fbThanks: "Merci, votre avis a été envoyé."
  }
};

function fmtDate(d, lang) {
  if (!d) return "";
  return new Date(d + "T12:00:00").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long" });
}

// Multi-select language chips with an "Other" box.
function LangPicker({ value, onChange, lang, T, single }) {
  const [other, setOther] = useState("");
  const extra = value.filter((v) => !LANGS.some((l) => l.id === v));
  const all = [...LANGS.map((l) => l.id), ...extra];
  const toggle = (id) => {
    if (single) return onChange(value[0] === id ? [] : [id]);
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  };
  const addOther = () => {
    const v = other.trim();
    if (!v) return;
    onChange(single ? [v] : value.includes(v) ? value : [...value, v]);
    setOther("");
  };
  return (
    <div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {all.map((id) => (
          <button type="button" key={id} style={value.includes(id) ? chipOn : chip} onClick={() => toggle(id)}>{langName(id, lang)}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <input style={{ ...input, flex: 1 }} value={other} maxLength={40} placeholder={T.other}
          onChange={(e) => setOther(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOther(); } }} />
        <button type="button" style={ghostBtn} onClick={addOther}>{T.add}</button>
      </div>
    </div>
  );
}

export function LanguageForm({ k, name, lang, onSave, onCancel }) {
  const T = TXT[lang];
  const [f, setF] = useState({
    first: k.first_language ? [k.first_language] : [],
    home: k.home_languages || [],
    who: k.who_speaks || "",
    rw: k.read_write || [],
    prev: k.previous_school_languages || [],
    french: k.french_level || "",
    read: !!k.can_read_in_class,
    note: k.note || ""
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!f.first.length) return setErr(T.needFirst);
    setBusy(true); setErr("");
    const e = await onSave({
      first_language: f.first[0], home_languages: f.home, who_speaks: f.who, read_write: f.rw,
      previous_school_languages: f.prev, french_level: f.french, can_read_in_class: f.read, note: f.note
    });
    setBusy(false);
    if (e) setErr(e);
  }
  return (
    <div style={{ marginTop: 8 }}>
      <label style={label}>{T.first(name)}</label>
      <LangPicker value={f.first} onChange={(v) => setF({ ...f, first: v })} lang={lang} T={T} single />
      <label style={label}>{T.home}</label>
      <LangPicker value={f.home} onChange={(v) => setF({ ...f, home: v })} lang={lang} T={T} />
      <label style={label}>{T.who}</label>
      <input style={input} value={f.who} maxLength={300} onChange={(e) => setF({ ...f, who: e.target.value })} />
      <label style={label}>{T.rw(name)}</label>
      <LangPicker value={f.rw} onChange={(v) => setF({ ...f, rw: v })} lang={lang} T={T} />
      <label style={label}>{T.prev}</label>
      <LangPicker value={f.prev} onChange={(v) => setF({ ...f, prev: v })} lang={lang} T={T} />
      <label style={label}>{T.fr(name)}</label>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {Object.entries(T.frOpts).map(([id, l]) => (
          <button type="button" key={id} style={f.french === id ? chipOn : chip} onClick={() => setF({ ...f, french: f.french === id ? "" : id })}>{l}</button>
        ))}
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 14, marginTop: 12 }}>
        <input type="checkbox" checked={f.read} onChange={(e) => setF({ ...f, read: e.target.checked })} style={{ marginTop: 3 }} />
        {T.read}
      </label>
      <label style={label}>{T.note}</label>
      <textarea style={{ ...input, minHeight: 60 }} value={f.note} maxLength={500} onChange={(e) => setF({ ...f, note: e.target.value })} />
      {err && <p style={{ color: COLORS.bad, fontSize: 13, margin: "8px 0 0" }}>{err}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={save}>{busy ? T.saving : T.save}</button>
        <button type="button" style={ghostBtn} onClick={onCancel}>{T.cancel}</button>
      </div>
    </div>
  );
}

// ---------- Parent Dashboard card ----------

export function LanguageSurveyCard() {
  const { language } = useLanguage();
  const lang = language === "fr" ? "fr" : "en";
  const T = TXT[lang];
  const [kids, setKids] = useState([]);
  const [done, setDone] = useState(null);
  const load = () => supabase.rpc("lang_survey_my_children").then(({ data }) => setKids(data || []));
  const loadDone = () => supabase.rpc("checkin_mine").then(({ data }) => setDone((data || [])[0] || null));
  useEffect(() => { load(); loadDone(); }, []);
  if (!kids.length || !kids[0].is_open) return null;
  return (
    <section className="bsf-card" style={{ ...card, borderColor: COLORS.brand }}>
      <h2 style={{ margin: "0 0 4px" }}>{T.title}</h2>
      <p style={{ margin: "0 0 4px", fontSize: 14, color: COLORS.muted }}>{T.intro(fmtDate(kids[0].deadline, lang))}</p>
      <p style={{ margin: "8px 0", padding: "8px 10px", fontSize: 13, background: COLORS.infoBg, color: COLORS.text2, borderRadius: 8 }}>{T.anonBox}</p>
      <h3 style={{ margin: "12px 0 2px", fontSize: 16 }}>{T.part1}</h3>
      <p style={{ margin: "0 0 4px", fontSize: 13, color: COLORS.muted }}>{T.part1Intro}</p>
      {kids.map((k) => <ChildLang key={k.student_id} k={k} lang={lang} reload={load} />)}
      <PolicyFeedback lang={lang} done={done?.policy_done} onDone={loadDone} />
      <SchoolSurvey lang={lang} done={done?.school_done} onDone={loadDone} />
    </section>
  );
}

function ChildLang({ k, lang, reload }) {
  const T = TXT[lang];
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const name = (k.name || "").split(" ")[0] || k.name;
  const done = !!k.updated_at;
  return (
    <div style={{ padding: "10px 0", borderTop: `1px solid ${COLORS.line}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ fontWeight: 600 }}>{k.name}</span>
        {done && <span style={pill("ok")}>{T.done}</span>}
      </div>
      {msg && <p style={{ fontSize: 13, color: COLORS.ok, margin: "6px 0 0" }}>{msg}</p>}
      {!open && (
        <button type="button" style={{ ...(done ? chip : ghostBtn), marginTop: 8 }} onClick={() => { setMsg(""); setOpen(true); }}>
          {done ? T.change : T.start}
        </button>
      )}
      {open && (
        <LanguageForm k={k} name={name} lang={lang} onCancel={() => setOpen(false)}
          onSave={async (v) => {
            const { error } = await supabase.rpc("lang_profile_submit", { p: { ...v, student_id: k.student_id } });
            if (error) return error.message;
            setOpen(false); setMsg(T.thanks); reload();
            return null;
          }} />
      )}
    </div>
  );
}

const partBox = { paddingTop: 12, borderTop: `1px solid ${COLORS.line}`, marginTop: 8 };

function Topics({ value, onChange, T }) {
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {Object.entries(T.topics).map(([id, l]) => {
        const on = value.includes(id);
        return (
          <button type="button" key={id} style={on ? chipOn : chip}
            onClick={() => onChange(on ? value.filter((v) => v !== id) : value.length >= 2 ? [value[1], id] : [...value, id])}>{l}</button>
        );
      })}
    </div>
  );
}

function PolicyFeedback({ lang, done, onDone }) {
  const T = TXT[lang];
  const [f, setF] = useState({ fits: "", missing: "", join_group: false });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    if (!f.fits) return setErr(T.fits);
    setBusy(true); setErr("");
    const { error } = await supabase.rpc("lang_feedback_submit", { p: f });
    setBusy(false);
    if (error) return setErr(error.message);
    onDone();
  }
  return (
    <div style={partBox}>
      <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>{T.part2}</h3>
      <ul style={{ margin: "0 0 8px", paddingLeft: 20, fontSize: 14, color: COLORS.text2 }}>
        {T.policy.map((p) => <li key={p} style={{ marginBottom: 4 }}>{p}</li>)}
      </ul>
      {done ? <p style={{ fontSize: 13, color: COLORS.ok, margin: 0 }}>{T.fbThanks}</p> : (
        <div>
          <label style={label}>{T.fits}</label>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {Object.entries(T.fitsOpts).map(([id, l]) => (
              <button type="button" key={id} style={f.fits === id ? chipOn : chip} onClick={() => setF({ ...f, fits: id })}>{l}</button>
            ))}
          </div>
          <label style={label}>{T.missing}</label>
          <textarea style={{ ...input, minHeight: 60 }} value={f.missing} maxLength={1000} onChange={(e) => setF({ ...f, missing: e.target.value })} />
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 14, marginTop: 10 }}>
            <input type="checkbox" checked={f.join_group} onChange={(e) => setF({ ...f, join_group: e.target.checked })} style={{ marginTop: 3 }} />
            {T.join}
          </label>
          <p style={{ fontSize: 12, color: COLORS.muted, margin: "6px 0 0" }}>{T.anon}</p>
          {err && <p style={{ color: COLORS.bad, fontSize: 13, margin: "8px 0 0" }}>{err}</p>}
          <button type="button" style={{ ...primaryBtn, marginTop: 10, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={send}>{T.sendFb}</button>
        </div>
      )}
    </div>
  );
}

function SchoolSurvey({ lang, done, onDone }) {
  const T = TXT[lang];
  const [f, setF] = useState({ score: null, best: [], improve: [], comment: "", contact: false });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    if (f.score === null) return setErr(T.needScore);
    setBusy(true); setErr("");
    const { error } = await supabase.rpc("school_survey_submit", { p: f });
    setBusy(false);
    if (error) return setErr(error.message);
    onDone();
  }
  return (
    <div style={partBox}>
      <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>{T.part3}</h3>
      {done ? <p style={{ fontSize: 13, color: COLORS.ok, margin: 0 }}>{T.fbThanks}</p> : (
        <div>
          <label style={{ ...label, marginTop: 0 }}>{T.score}</label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(11, minmax(28px, 1fr))", gap: 4 }}>
            {Array.from({ length: 11 }, (_, n) => (
              <button type="button" key={n} aria-label={String(n)} onClick={() => setF({ ...f, score: n })}
                style={{ ...(f.score === n ? chipOn : chip), padding: "8px 0", minWidth: 0, textAlign: "center" }}>{n}</button>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: COLORS.muted, marginTop: 4 }}>
            <span>0 · {T.scoreLow}</span><span>10 · {T.scoreHigh}</span>
          </div>
          <label style={label}>{T.best}</label>
          <Topics value={f.best} onChange={(v) => setF({ ...f, best: v })} T={T} />
          <label style={label}>{T.improve}</label>
          <Topics value={f.improve} onChange={(v) => setF({ ...f, improve: v })} T={T} />
          <label style={label}>{T.comment}</label>
          <textarea style={{ ...input, minHeight: 60 }} value={f.comment} maxLength={1000} onChange={(e) => setF({ ...f, comment: e.target.value })} />
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 14, marginTop: 10 }}>
            <input type="checkbox" checked={f.contact} onChange={(e) => setF({ ...f, contact: e.target.checked })} style={{ marginTop: 3 }} />
            {T.contact}
          </label>
          <p style={{ fontSize: 12, color: COLORS.muted, margin: "6px 0 0" }}>{T.contactNote}</p>
          {err && <p style={{ color: COLORS.bad, fontSize: 13, margin: "8px 0 0" }}>{err}</p>}
          <button type="button" style={{ ...primaryBtn, marginTop: 10, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={send}>{T.sendSchool}</button>
        </div>
      )}
    </div>
  );
}

// ---------- Office view (Accreditation page, admin) ----------

const countBy = (rows, pick) => {
  const m = new Map();
  rows.forEach((r) => [].concat(pick(r) || []).forEach((v) => v && m.set(v, (m.get(v) || 0) + 1)));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

export function LanguageSurveyOffice() {
  const [settings, setSettings] = useState(null);
  const [students, setStudents] = useState([]);
  const [rows, setRows] = useState([]);
  const [fb, setFb] = useState([]);
  const [school, setSchool] = useState([]);
  const [vols, setVols] = useState([]);
  const [counts, setCounts] = useState(null);
  const [deadline, setDeadline] = useState("");
  const [paper, setPaper] = useState(null);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [allowed, setAllowed] = useState(true);

  async function load() {
    const [st, s, p, f] = await Promise.all([
      supabase.from("lang_survey_settings").select("*").eq("id", 1).single(),
      supabase.from("students").select("id, full_name, first_name, last_name, grade").is("withdrawn_on", null).order("full_name"),
      supabase.from("family_language_profiles").select("*"),
      supabase.rpc("lang_feedback_results")
    ]);
    const [ss, vv, cc] = await Promise.all([supabase.rpc("school_survey_results"), supabase.rpc("checkin_volunteers"), supabase.rpc("checkin_counts")]);
    if (f.error) { setAllowed(false); return; }
    setSettings(st.data); setDeadline(st.data?.deadline || "");
    const round = st.data?.round;
    setStudents(s.data || []); setRows(p.data || []);
    setFb((f.data || []).filter((x) => x.round === round));
    setSchool((ss.data || []).filter((x) => x.round === round));
    setVols((vv.data || []).filter((x) => x.round === round));
    setCounts((cc.data || [])[0] || null);
  }
  useEffect(() => { load(); }, []);

  const byStudent = useMemo(() => new Map(rows.map((r) => [r.student_id, r])), [rows]);
  if (!allowed || !settings) return null;

  const nameOf = (s) => [s.first_name, s.last_name].filter(Boolean).join(" ") || s.full_name;
  const answered = students.filter((s) => byStudent.has(s.id));
  const missing = students.filter((s) => !byStudent.has(s.id));
  const pct = students.length ? Math.round((100 * answered.length) / students.length) : 0;
  const line = (pairs) => pairs.length ? pairs.map(([k, n]) => `${k} ${n}`).join(" · ") : "None yet";
  const frLabels = TXT.en.frOpts;
  const topic = (id) => TXT.en.topics[id] || id;
  const prom = school.filter((x) => x.score >= 9).length;
  const det = school.filter((x) => x.score <= 6).length;
  const nps = school.length ? Math.round((100 * (prom - det)) / school.length) : null;
  const volsOf = (k) => vols.filter((v) => v.kind === k);

  async function toggle(openIt) {
    if (openIt && !window.confirm("Open the family check-in and send a notice to every parent?")) return;
    const { data, error } = await supabase.rpc("lang_survey_open", { p_open: openIt, p_deadline: deadline || null });
    if (error) return window.alert(error.message);
    setMsg(openIt ? `Open. Notice sent to ${data} parents.` : "Closed.");
    load();
  }

  return (
    <section className="bsf-card">
      <div className="bsf-row-head">
        <h2>Family check-in ({settings.round})</h2>
        <span style={pill(settings.is_open ? "ok" : "neutral")}>{settings.is_open ? "Open" : "Closed"}</span>
      </div>
      <p className="bsf-muted" style={{ margin: "0 0 8px" }}>
        Parents answer on their Dashboard, in English or French: 1. each child's languages (named, evidence for the Language Policy),
        2. their opinion of the Language Policy and 3. their opinion of the school. Parts 2 and 3 are anonymous: no names are stored with the answers.
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
        <label style={{ fontSize: 13, color: COLORS.muted }}>Answer by<br />
          <input type="date" style={input} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
        {settings.is_open
          ? <button style={ghostBtn} onClick={() => toggle(false)}>Close the check-in</button>
          : <button style={primaryBtn} onClick={() => toggle(true)}>Open and notify parents</button>}
      </div>
      {msg && <p style={{ fontSize: 13, color: COLORS.ok, margin: "6px 0 0" }}>{msg}</p>}

      <p style={{ margin: "12px 0 4px", fontSize: 14 }}>
        Languages: <strong>{answered.length} of {students.length} students</strong> ({pct}%)
        {counts && <> · Policy: <strong>{counts.policy} of {counts.parents} parents</strong> · School: <strong>{counts.school} of {counts.parents} parents</strong></>}
      </p>
      {school.length > 0 && (
        <div style={{ fontSize: 13, color: COLORS.text2, display: "grid", gap: 3, margin: "6px 0" }}>
          <div><strong>Would recommend:</strong> {prom} gave 9-10 · {school.length - prom - det} gave 7-8 · {det} gave 0-6
            · <strong>score {nps > 0 ? "+" : ""}{nps}</strong> <span className="bsf-muted">(% of 9-10 minus % of 0-6, from -100 to +100)</span></div>
          <div><strong>Best:</strong> {line(countBy(school, (x) => (x.best || []).map(topic)))}</div>
          <div><strong>To improve:</strong> {line(countBy(school, (x) => (x.improve || []).map(topic)))}</div>
        </div>
      )}
      {rows.length > 0 && (
        <div style={{ fontSize: 13, color: COLORS.text2, display: "grid", gap: 3 }}>
          <div><strong>First language:</strong> {line(countBy(rows, (r) => r.first_language))}</div>
          <div><strong>Spoken at home:</strong> {line(countBy(rows, (r) => r.home_languages))}</div>
          <div><strong>French:</strong> {line(countBy(rows, (r) => frLabels[r.french_level]))}</div>
          <div><strong>Parents offering to read in class:</strong> {rows.filter((r) => r.can_read_in_class).length}</div>
        </div>
      )}

      <button className="bsf-textbtn" style={{ marginTop: 8 }} onClick={() => setShow(!show)}>{show ? "Hide details" : "Show each student and the opinions"}</button>
      {show && (
        <div style={{ marginTop: 8 }}>
          {missing.length > 0 && (
            <>
              <h3 style={{ fontSize: 14, margin: "8px 0 4px" }}>Not answered yet ({missing.length})</h3>
              {missing.map((s) => (
                <div key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
                  <span>{nameOf(s)} <span className="bsf-muted">· {s.grade}</span></span>
                  <button className="bsf-textbtn" onClick={() => setPaper(s)}>Enter from paper</button>
                </div>
              ))}
            </>
          )}
          <h3 style={{ fontSize: 14, margin: "12px 0 4px" }}>Answered ({answered.length})</h3>
          {answered.map((s) => {
            const r = byStudent.get(s.id);
            return (
              <div key={s.id} style={{ padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong>{nameOf(s)} <span className="bsf-muted" style={{ fontWeight: 400 }}>· {s.grade}{r.source === "paper" ? " · paper" : ""}</span></strong>
                  <button className="bsf-textbtn" onClick={() => setPaper(s)}>Edit</button>
                </div>
                <div>First: {r.first_language} · Home: {(r.home_languages || []).join(", ") || "-"} · Reads/writes: {(r.read_write || []).join(", ") || "-"}</div>
                <div>Previous schools: {(r.previous_school_languages || []).join(", ") || "-"} · French: {frLabels[r.french_level] || "-"}{r.can_read_in_class ? " · Will read in class" : ""}</div>
                {r.who_speaks && <div className="bsf-muted">{r.who_speaks}</div>}
                {r.note && <div className="bsf-muted">Note: {r.note}</div>}
              </div>
            );
          })}
          <h3 style={{ fontSize: 14, margin: "12px 0 4px" }}>Opinions of the school ({school.length})</h3>
          {school.map((x, i) => (
            <div key={i} style={{ padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 13 }}>
              <strong>{x.score}/10</strong>
              {(x.best || []).length > 0 && <> · Best: {x.best.map(topic).join(", ")}</>}
              {(x.improve || []).length > 0 && <> · Improve: {x.improve.map(topic).join(", ")}</>}
              {x.comment && <div>{x.comment}</div>}
            </div>
          ))}
          <h3 style={{ fontSize: 14, margin: "12px 0 4px" }}>Parents who gave their name</h3>
          <div style={{ fontSize: 13 }}>
            <div><strong>Happy to recommend, can be contacted:</strong> {volsOf("recommend_contact").map((v) => v.parent_name || v.email).join(", ") || "None yet"}</div>
            <div><strong>Want to join the policy review group:</strong> {volsOf("policy_group").map((v) => v.parent_name || v.email).join(", ") || "None yet"}</div>
          </div>
          <h3 style={{ fontSize: 14, margin: "12px 0 4px" }}>Opinions on the policy ({fb.length})</h3>
          {fb.length > 0 && <p style={{ fontSize: 13, margin: "0 0 4px" }}>{line(countBy(fb, (x) => TXT.en.fitsOpts[x.fits]))}</p>}
          {fb.map((x, i) => (
            <div key={i} style={{ padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 13 }}>
              <strong>{TXT.en.fitsOpts[x.fits]}</strong>
              {x.missing && <div>{x.missing}</div>}
            </div>
          ))}
        </div>
      )}

      {paper && (
        <div style={{ marginTop: 12, padding: 12, background: COLORS.surface2, borderRadius: 12 }}>
          <strong>{nameOf(paper)}: answers from a paper form</strong>
          <LanguageForm k={byStudent.get(paper.id) || {}} name={paper.first_name || nameOf(paper)} lang="en" onCancel={() => setPaper(null)}
            onSave={async (v) => {
              const { error } = await supabase.rpc("lang_profile_submit", { p: { ...v, student_id: paper.id } });
              if (error) return error.message;
              setPaper(null); load();
              return null;
            }} />
        </div>
      )}
    </section>
  );
}
