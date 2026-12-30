// BrightPath: the student practice section (Myri, 20 Dec 2026). Tables and rules: supabase/brightpath.sql.
//
// Students practise Math (Common Core), ESL and later Phonics, one skill (standard) at a time.
// Every math question reminds them to show their work on paper; at the end of a set they can add a
// photo of that paper. ESL questions read words aloud (the device's own voice) and speaking questions
// let the student record themselves and compare. A skill becomes a milestone when it is mastered
// (rules in the SQL). Answers are checked in the database, never in the browser.
//
// Who sees what: staff see their classes' progress and can set practice (teachers); the admin also
// approves the content and opens BrightPath to families. Parents see a welcome screen the first time,
// then their children's progress, and can practise with a young child. Families see BrightPath only
// once the admin turns it on. Parent text follows the EN/FR toggle; student and staff screens are English.

import { forwardRef, lazy, Suspense, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  Volume2, Lightbulb, PenLine, Camera, CheckCircle2, XCircle, ArrowLeft, Milestone, Mic, Square, Loader2,
  Pencil, BookOpen, Backpack, Scissors, Ruler, Eraser, Laptop, Clock, Armchair, Calculator,
  Sun, Moon, Fish, Dog, Bus, Cat, Key, Pen, Heart, Leaf, Rabbit, Gift, Ship, Shell, Cherry, ThumbsUp, Bed, Map, Bell, Cake, Star, Bike, Book, Ear, CupSoda,
  Banana, Bone, Box, Bug, Candy, Carrot, Crown, Drum, Fan, Flag, Guitar, Ham, Hammer, Hand, Lamp, Lock, Milk, Nut, Pizza, Plug, Rat, Rocket, Sandwich, Snail, Soup, Tent, TrainFront, Truck, Turtle, Umbrella, Worm,
  Circle, Triangle, RectangleHorizontal, Apple, Car, Undo2, Eraser as EraserIcon, Trash2, Maximize2, Minimize2
} from "lucide-react";
import { supabase } from "./lib/supabaseClient";
import { BrainGamesMenu, BrainGame, ClassGames } from "./BrainGames";
import { sayAloud } from "./lib/sound";
import { PreNGames, isPreN } from "./PreNGames";
import { useLanguage } from "./lib/i18n";
import { uploadAttachment, getAttachmentUrl } from "./lib/attachments";
import { GRADES } from "./data/constants";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, label as labelStyle, pill } from "./ui/tokens";

const StudentSignIn = lazy(() => import("./StudentSignIn"));

const card = { ...cardToken, marginBottom: 14 };
const h2 = { margin: 0, fontSize: 17, fontWeight: 600 };
const small = { fontSize: 13, color: COLORS.muted };
const wrap = { maxWidth: 960, margin: "0 auto" };

export const ICONS = { Pencil, BookOpen, Backpack, Scissors, Ruler, Eraser, Laptop, Clock, Armchair, Calculator,
  Sun, Moon, Fish, Dog, Bus, Cat, Key, Pen, Heart, Leaf, Rabbit, Gift, Ship, Shell, Cherry, ThumbsUp, Bed, Map, Bell, Cake, Star, Bike, Book, Ear, CupSoda,
  Circle, Square, Triangle, RectangleHorizontal, Apple, Car,
  Banana, Bone, Box, Bug, Candy, Carrot, Crown, Drum, Fan, Flag, Guitar, Ham, Hammer, Hand, Lamp, Lock, Milk, Nut, Pizza, Plug, Rat, Rocket, Sandwich, Snail, Soup, Tent, TrainFront, Truck, Turtle, Umbrella, Worm };

export const SUBJECTS = [
  { id: "math", label: "Math", fr: "Mathématiques", color: COLORS.brand, bg: COLORS.tint },
  { id: "english", label: "English", fr: "Anglais", color: "#5B3F8F", bg: "#EFEAF7" },
  { id: "esl", label: "ESL", fr: "Anglais (ESL)", color: COLORS.info, bg: COLORS.infoBg },
  { id: "phonics", label: "Phonics", fr: "Phonétique", color: "#8A5A00", bg: COLORS.warnBg },
  // Brain games (Myri, 20 Dec 2026): patterns, logic and number puzzles, one set per grade.
  { id: "brain", label: "Brain games", fr: "Jeux de réflexion", color: COLORS.ok, bg: COLORS.okBg }
];
const subjectOf = (id) => SUBJECTS.find((s) => s.id === id) || SUBJECTS[0];

const STATUS = {
  not_started: { en: "Not started", fr: "Pas commencé", tone: "neutral" },
  practicing: { en: "Practicing", fr: "En cours", tone: "warn" },
  mastered: { en: "Milestone reached", fr: "Étape franchie", tone: "ok" },
  review: { en: "Time to review", fr: "À revoir", tone: "info" }
};
const isDone = (s) => s === "mastered" || s === "review";

const minutes = (sec) => {
  const m = Math.round((sec || 0) / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
};
const dayLabel = (iso, fr) => iso ? new Date(iso).toLocaleDateString(fr ? "fr-FR" : "en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Abidjan" }) : "";
const firstName = (s) => s?.firstName || (s?.name || "").split(" ")[0] || "";

export { useBrightPathOn } from "./lib/brightpathOn";

// ---------------------------------------------------------------------------
// Entry

export default function BrightPathTab({ profile, data }) {
  const role = profile?.role;
  if (role === "parent") return <ParentBrightPath profile={profile} data={data} />;
  if (role === "student") {
    const me = (data?.students || []).find((s) => (profile.student_ids || [])[0] === s.id);
    return <StudentBrightPath student={me} />;
  }
  return <StaffBrightPath profile={profile} data={data} />;
}

function Hero({ eyebrow, title, sub }) {
  return (
    <div className="bsf-hero">
      <p className="bsf-eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      {sub && <p className="bsf-hero-sub">{sub}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Student

function StudentBrightPath({ student }) {
  const [playing, setPlaying] = useState(null);
  const [reload, setReload] = useState(0);
  if (!student) return <div className="bsf-screen"><p className="bsf-muted">No student linked to this account.</p></div>;
  if (playing?.game) {
    return <div className="bsf-screen"><div style={wrap}><BrainGame student={student} game={playing.game} fr={false} onClose={() => setPlaying(null)} /></div></div>;
  }
  if (playing) {
    return (
      <div className="bsf-screen"><div style={wrap}>
        <Player hubStudentId={student.id} skill={playing.skill} assignment={playing.assignment} count={playing.count} young={YOUNG.includes(student.grade)}
          onClose={() => { setPlaying(null); setReload((n) => n + 1); }} />
      </div></div>
    );
  }
  return (
    <div className="bsf-screen"><div style={wrap}>
      <Hero eyebrow="BrightPath" title={`Hello, ${firstName(student)}`} sub="Every step, mastered." />
      <ChildHome key={reload} student={student} onPractise={setPlaying} fr={false} audience="student" />
    </div></div>
  );
}

// ---------------------------------------------------------------------------
// Parent

const PTXT = {
  en: {
    welcomeTitle: "Welcome to BrightPath",
    welcomeLead: "BrightPath is your child's personal learning path at BrightSteps: practice in Math and English, step by step, at the right level.",
    how: [
      ["One skill at a time", "Every question practises one clear skill from your child's grade. Your child moves forward one skill at a time."],
      ["Real progress, not points", "A skill becomes a milestone only when your child answers correctly, without hints, on different days. Mastered skills come back later for review."],
      ["Work on paper", "For every math question, your child writes their work on paper, as in class. At the end they can add a photo of it for the teacher."],
      ["Listening and speaking", "In English, the Hub reads words and sentences aloud, and your child records their voice to practice speaking."]
    ],
    helpTitle: "How you can help at home",
    help: ["Set a short, regular time: 15 minutes, 3 or 4 times a week.", "Give your child paper and a pencil before they start.", "Encourage effort, not speed. Wrong answers come with the steps to understand."],
    start: "Start",
    what: "What is BrightPath?",
    noChildren: "No child linked to your account.",
    practiseTogether: "Practice together",
    youngNote: "For young children, sit with your child: read the question together and let them answer."
  },
  fr: {
    welcomeTitle: "Bienvenue sur BrightPath",
    welcomeLead: "BrightPath est le parcours d'apprentissage personnel de votre enfant à BrightSteps : des exercices de mathématiques et d'anglais, étape par étape, au bon niveau.",
    how: [
      ["Une compétence à la fois", "Chaque question travaille une compétence précise du niveau de votre enfant. Votre enfant avance une compétence à la fois."],
      ["De vrais progrès, pas des points", "Une compétence devient une étape franchie seulement lorsque votre enfant répond juste, sans indice, sur plusieurs jours. Les compétences maîtrisées reviennent plus tard pour être révisées."],
      ["Travail sur papier", "Pour chaque question de mathématiques, votre enfant écrit sa démarche sur papier, comme en classe. À la fin, il peut en ajouter une photo pour l'enseignant(e)."],
      ["Écoute et expression orale", "En anglais, le Hub lit les mots et les phrases à voix haute, et votre enfant enregistre sa voix pour s'entraîner à parler."]
    ],
    helpTitle: "Comment aider à la maison",
    help: ["Prévoyez un moment court et régulier : 15 minutes, 3 ou 4 fois par semaine.", "Donnez à votre enfant une feuille et un crayon avant de commencer.", "Encouragez l'effort, pas la vitesse. Chaque erreur est suivie des étapes pour comprendre."],
    start: "Commencer",
    what: "Qu'est-ce que BrightPath ?",
    noChildren: "Aucun enfant n'est lié à votre compte.",
    practiseTogether: "S'exercer ensemble",
    youngNote: "Pour les plus jeunes, asseyez-vous avec votre enfant : lisez la question ensemble et laissez-le répondre."
  }
};

// Grades 3-7 practice ESL by English level, not by grade (Myri, 20 Dec 2026): these stand where a grade stands.
const ESL_LEVELS = ["Beginner", "Intermediate", "Advanced"];
export const GROUPS = [...GRADES, "ESL Placement", ...ESL_LEVELS.map((l) => `ESL ${l}`)];
const UPPER = ["Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8"];

const YOUNG = ["Pre-N", "PreK", "Kindergarten", "Grade 1", "Grade 2"];

function ParentBrightPath({ profile, data }) {
  const { language } = useLanguage();
  const fr = language === "fr";
  const T = PTXT[fr ? "fr" : "en"];
  const kids = (data?.students || []).filter((s) => (profile.student_ids || []).includes(s.id));
  const [welcome, setWelcome] = useState(null); // null = loading, true = show, false = seen
  const [childId, setChildId] = useState(kids[0]?.id || null);
  const [playing, setPlaying] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    supabase.from("bp_welcome_seen").select("user_id").eq("user_id", profile.id).maybeSingle()
      .then(({ data: row }) => { if (live) setWelcome(!row); });
    return () => { live = false; };
  }, [profile.id]);

  const done = async () => {
    setWelcome(false);
    await supabase.from("bp_welcome_seen").upsert({ user_id: profile.id });
  };

  if (welcome === null) return <div className="bsf-screen"><p className="bsf-muted">…</p></div>;
  if (welcome) return <Welcome T={T} onStart={done} />;
  if (kids.length === 0) return <div className="bsf-screen"><p className="bsf-muted">{T.noChildren}</p></div>;
  const child = kids.find((k) => k.id === childId) || kids[0];

  if (playing?.game) {
    return <div className="bsf-screen"><div style={wrap}><BrainGame student={child} game={playing.game} fr={fr} onClose={() => setPlaying(null)} /></div></div>;
  }
  if (playing) {
    return (
      <div className="bsf-screen"><div style={wrap}>
        <Player hubStudentId={child.id} skill={playing.skill} assignment={playing.assignment} count={playing.count} parentFr={fr} young={YOUNG.includes(child.grade)}
          onClose={() => { setPlaying(null); setReload((n) => n + 1); }} />
      </div></div>
    );
  }
  return (
    <div className="bsf-screen"><div style={wrap}>
      <Hero eyebrow="BrightPath" title={fr ? `Le parcours de ${firstName(child)}` : `${firstName(child)}'s path`} sub={fr ? "Chaque étape, maîtrisée." : "Every step, mastered."} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        {kids.length > 1 ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {kids.map((k) => (
              <button key={k.id} style={k.id === child.id ? chipOn : chip} onClick={() => setChildId(k.id)}>{firstName(k)}</button>
            ))}
          </div>
        ) : <span />}
        <button style={{ ...ghostBtn, minHeight: 36 }} onClick={() => setWelcome(true)}>{T.what}</button>
      </div>
      {YOUNG.includes(child.grade) && !isPreN(child.grade) && <p style={{ ...small, margin: "0 0 12px" }}>{T.youngNote}</p>}
      <ChildHome key={`${child.id}-${reload}`} student={child} onPractise={setPlaying} fr={fr} audience="parent" practiseLabel={T.practiseTogether} />
    </div></div>
  );
}

function Welcome({ T, onStart }) {
  return (
    <div className="bsf-screen"><div style={{ ...wrap, maxWidth: 720 }}>
      <section style={{ ...card, padding: 22 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <span style={{ width: 44, height: 44, borderRadius: 12, background: COLORS.brand, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Milestone size={24} /></span>
          <h1 style={{ margin: 0, fontSize: 24 }}>{T.welcomeTitle}</h1>
        </div>
        <p style={{ fontSize: 16, lineHeight: 1.55, margin: "0 0 16px" }}>{T.welcomeLead}</p>
        <div style={{ display: "grid", gap: 10 }}>
          {T.how.map(([title, text]) => (
            <div key={title} style={{ background: COLORS.surface2, borderRadius: 12, padding: "12px 14px" }}>
              <strong style={{ display: "block", marginBottom: 2 }}>{title}</strong>
              <span style={{ fontSize: 14, lineHeight: 1.5, color: COLORS.text2 }}>{text}</span>
            </div>
          ))}
        </div>
        <h2 style={{ ...h2, margin: "18px 0 8px" }}>{T.helpTitle}</h2>
        <ul style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6, fontSize: 14, lineHeight: 1.5 }}>
          {T.help.map((x) => <li key={x}>{x}</li>)}
        </ul>
        <button style={{ ...primaryBtn, marginTop: 18, minHeight: 46, padding: "12px 24px", fontSize: 16 }} onClick={onStart}>{T.start}</button>
      </section>
    </div></div>
  );
}

// ---------------------------------------------------------------------------
// One child's BrightPath home (student, parent, and staff looking at one student)

function useOverview(hubId, reloadKey) {
  const [ov, setOv] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    setOv(null); setErr("");
    supabase.rpc("bp_student_overview", { p_hub_student: hubId }).then(({ data, error }) => {
      if (!live) return;
      if (error) setErr(error.message || "Could not load"); else setOv(data);
    });
    return () => { live = false; };
  }, [hubId, reloadKey]);
  return { ov, err };
}

// Pre-N (Myri, 23 Dec 2026): five games to play with an adult, and nothing else: no practice, no milestones, no Brain games.
export function ChildHome(props) {
  if (!isPreN(props.student.grade)) return <PathHome {...props} />;
  if (props.audience === "staff") return <PreNStaffNote />;
  return <PreNGames fr={props.fr} />;
}

function PreNStaffNote() {
  return <section style={card}><p style={{ margin: 0 }}>Pre-N children play five games with an adult. There are no questions, milestones or scores, so nothing is recorded here. Their progress is in the Learning Journal.</p></section>;
}

function PathHome({ student, onPractise, fr, audience, practiseLabel }) {
  const { ov, err } = useOverview(student.id, 0);
  const [subject, setSubject] = useState(null);
  if (err) return <p className="bsf-formerror">{err}</p>;
  if (!ov) return <p className="bsf-muted">{fr ? "Chargement…" : "Loading…"}</p>;
  const skills = ov.skills || [];
  const canPlay = audience !== "staff";
  // Brain games (Myri, 21 Dec 2026): the Brain games tab always shows the four games, even with no teasers.
  const subjects = SUBJECTS.filter((s) => skills.some((k) => k.subject === s.id) || (s.id === "brain" && canPlay));
  if (skills.length === 0 && !canPlay) {
    return <section style={card}><p style={{ margin: 0 }}>{fr ? "Les exercices pour cette classe arrivent bientôt." : "Practice for this class is coming soon."}</p></section>;
  }
  const active = subject || subjects[0]?.id;
  const list = skills.filter((k) => k.subject === active);
  const canPractise = audience !== "staff";
  const week = ov.week || {};

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 14 }}>
        {subjects.map((s) => {
          const ks = skills.filter((k) => k.subject === s.id);
          const m = ks.filter((k) => isDone(k.status)).length;
          const pct = ks.length ? Math.round((m / ks.length) * 100) : 0;
          return (
            <button key={s.id} onClick={() => setSubject(s.id)} style={{ ...cardToken, textAlign: "left", cursor: "pointer", fontFamily: "inherit", borderColor: active === s.id ? s.color : COLORS.line, borderWidth: active === s.id ? 2 : 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <strong style={{ fontSize: 17, color: s.color }}>{fr ? s.fr : s.label}</strong>
                <span style={small}>{s.id === "brain" && canPlay ? (fr ? "Jeux + énigmes" : "Games + teasers") : `${m} / ${ks.length} ${fr ? "étapes" : "milestones"}`}</span>
              </div>
              <div style={{ height: 9, background: COLORS.neutralBg, borderRadius: 6, overflow: "hidden", marginTop: 10 }}>
                <div style={{ width: `${pct}%`, height: "100%", background: s.color }} />
              </div>
            </button>
          );
        })}
      </div>

      {(ov.assignments || []).length > 0 && (
        <section style={card}>
          <h2 style={h2}>{fr ? "Donné par l'enseignant(e)" : "From your teacher"}</h2>
          <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
            {ov.assignments.map((a) => {
              const s = subjectOf(a.subject);
              const finished = a.done >= a.questions;
              return (
                <div key={a.id} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: 12 }}>
                  <span style={pill({ bg: s.bg, fg: s.color })}>{fr ? s.fr : s.label}</span>
                  <div style={{ flex: "1 1 180px" }}>
                    <strong>{a.title}</strong>
                    <div style={small}>{[a.by, `${a.questions} ${fr ? "questions" : "questions"}`, a.due_date ? `${fr ? "pour le" : "due"} ${dayLabel(a.due_date, fr)}` : null].filter(Boolean).join(" · ")}</div>
                  </div>
                  {finished
                    ? <span style={pill("ok")}>{fr ? "Terminé" : "Done"}</span>
                    : canPractise
                    ? <button style={primaryBtn} onClick={() => onPractise({ skill: skills.find((k) => k.id === a.skill_id) || { id: a.skill_id, title: a.title, subject: a.subject, code: a.code }, assignment: a.id, count: a.questions })}>{practiseLabel || "Start"}</button>
                    : <span style={pill(a.done > 0 ? "warn" : "neutral")}>{a.done} / {a.questions}</span>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {active === "brain" && canPlay && <BrainGamesMenu student={student} fr={fr} onPlay={onPractise} />}

      {list.length > 0 && <section style={card}>
        <h2 style={h2}>{active === "brain" && audience !== "staff" ? (fr ? "Énigmes" : "Brain teasers") : audience === "staff" ? `${subjectOf(active).label} standards` : fr ? `Compétences en ${subjectOf(active).fr.toLowerCase()}` : `${subjectOf(active).label} skills`}</h2>
        {active === "esl" && ov.esl_upper && (
          <p style={{ ...small, margin: "6px 0 0" }}>{ov.esl_level
            ? (fr ? `Niveau d'anglais : ${{ Beginner: "débutant", Intermediate: "intermédiaire", Advanced: "avancé" }[ov.esl_level.level]}` : `English level: ${ov.esl_level.level}`)
            : (fr ? "Commencez par ce petit test de 15 questions : il choisit les exercices au bon niveau." : "Start with this short check of 15 questions. It chooses practice at the right level.")}</p>
        )}
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          {list.map((k) => {
            const st = STATUS[k.status] || STATUS.not_started;
            const acc = k.answered ? Math.round((k.correct / k.answered) * 100) : null;
            return (
              <div key={k.id} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: 12 }}>
                <div style={{ flex: "1 1 220px" }}>
                  {/* Families never see standard codes (Myri, 20 Dec 2026); staff do. */}
                  {(audience === "staff" || k.strand) && <div style={{ ...small, fontWeight: 600 }}>{audience === "staff" ? `${k.code}${k.strand ? ` · ${k.strand}` : ""}` : k.strand}</div>}
                  <strong style={{ display: "block" }}>{k.title}</strong>
                  {k.i_can && <div style={small}>{k.i_can}</div>}
                  {acc !== null && <div style={{ ...small, marginTop: 2 }}>{k.answered} {fr ? "réponses" : "answers"} · {acc}% {fr ? "justes" : "correct"}</div>}
                </div>
                <span style={pill(st.tone)}>{fr ? st.fr : st.en}</span>
                {canPractise && <button style={k.status === "mastered" ? ghostBtn : primaryBtn} onClick={() => onPractise({ skill: k })}>
                  {k.status === "not_started" ? (practiseLabel || (fr ? "Commencer" : "Start")) : k.status === "mastered" ? (fr ? "Encore" : "Practice again") : (fr ? "Continuer" : "Continue")}
                </button>}
              </div>
            );
          })}
        </div>
      </section>}

      <section style={card}>
        <h2 style={h2}>{fr ? "Cette semaine" : "This week"}</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10, marginTop: 10 }}>
          <Stat n={week.answered || 0} l={fr ? "questions" : "questions answered"} />
          <Stat n={week.answered ? `${Math.round((week.first_try / week.answered) * 100)}%` : "–"} l={fr ? "justes du premier coup" : "right the first time"} />
          <Stat n={minutes(week.seconds)} l={fr ? "de pratique" : "practicing"} />
          <Stat n={week.days || 0} l={fr ? "jours actifs" : "days active"} />
        </div>
      </section>

      {(ov.recent || []).length > 0 && <Recent recent={ov.recent} fr={fr} />}
    </>
  );
}

function Stat({ n, l }) {
  return (
    <div style={{ background: COLORS.surface2, borderRadius: 12, padding: "10px 12px" }}>
      <div style={{ fontSize: 22, fontWeight: 700 }}>{n}</div>
      <div style={small}>{l}</div>
    </div>
  );
}

function Recent({ recent, fr }) {
  return (
    <section style={card}>
      <h2 style={h2}>{fr ? "Séances récentes" : "Recent practice"}</h2>
      <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
        {recent.map((r) => (
          <div key={r.id} style={{ borderTop: `1px solid ${COLORS.line}`, paddingTop: 8 }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
              <span><strong>{r.skill}</strong></span>
              <span style={small}>{dayLabel(r.started_at, fr)} · {r.correct} / {r.answered} {fr ? "justes" : "correct"}</span>
            </div>
            {((r.work_photos || []).length > 0 || (r.voice || []).length > 0) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
                {(r.work_photos || []).map((p) => <FileThumb key={p.path} file={p} />)}
                {(r.voice || []).map((v) => <AudioFile key={v.path} file={v} />)}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function useFileUrl(path) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let live = true; if (path) getAttachmentUrl(path).then((u) => live && setUrl(u)).catch(() => {}); return () => { live = false; }; }, [path]);
  return url;
}
function FileThumb({ file }) {
  const url = useFileUrl(file.path);
  if (!url) return <span style={{ ...small, display: "inline-block", width: 72, height: 72, background: COLORS.surface2, borderRadius: 8 }} />;
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Work on paper" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, border: `1px solid ${COLORS.line}` }} /></a>;
}
function AudioFile({ file }) {
  const url = useFileUrl(file.path);
  return url ? <audio controls src={url} style={{ height: 36, maxWidth: 260 }} /> : null;
}

// ---------------------------------------------------------------------------
// Audio: the device reads English aloud (no download, works offline on most phones and Chromebooks).

export const speak = (text, slow) => sayAloud(text, { rate: slow ? 0.6 : 0.85 });
const canSpeak = () => typeof window !== "undefined" && !!window.speechSynthesis;

// "Read it to me" for PreK-Grade 2 (Myri, 20 Dec 2026): young children, and ESL students, can't always read the question.
// Reads the question, and the choices too, except in Phonics, where reading the words would give the answer away.
// It never reads the hidden ESL word ("Listen" plays that) or the answer.
export function readAloudText(item, subject) {
  const say = (t) => String(t || "")
    .replace(/_{2,}/g, " blank ")
    .replace(/=\s*\?/g, " equals what? ")
    .replace(/\?\s*([+−-])/g, " what $1")
    .replace(/\+/g, " plus ").replace(/[−–]/g, " minus ").replace(/×/g, " times ").replace(/÷/g, " divided by ").replace(/=/g, " equals ")
    .replace(/(^|\s)\?(?=\s|$)/g, " what")
    .replace(/\s+/g, " ").trim();
  let text = say(item.prompt);
  const choices = item.choices || [];
  if (choices.length && subject !== "phonics" && item.kind === "choice") {
    const labels = choices.map((c) => say(c.label));
    text += ` Is it: ${labels.slice(0, -1).join(", ")}, or ${labels[labels.length - 1]}?`;
  }
  return text;
}

function ListenButtons({ text }) {
  useEffect(() => { if (canSpeak()) window.speechSynthesis.getVoices(); }, []);
  if (!canSpeak()) return <p style={small}>This device can't read aloud. Ask an adult to read it for you.</p>;
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button type="button" style={{ ...primaryBtn, background: COLORS.info, display: "inline-flex", alignItems: "center", gap: 8, minHeight: 48, fontSize: 16 }} onClick={() => speak(text, false)}>
        <Volume2 size={20} /> Listen
      </button>
      <button type="button" style={{ ...ghostBtn, minHeight: 48 }} onClick={() => speak(text, true)}>Slower</button>
    </div>
  );
}

// Record, then play back to compare with the model.
function pickType() {
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac", "audio/ogg"];
  if (typeof MediaRecorder === "undefined") return null;
  return options.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
}
function SayRecorder({ onSaved }) {
  const [state, setState] = useState("idle");
  const [err, setErr] = useState("");
  const [localUrl, setLocalUrl] = useState(null);
  const rec = useRef(null); const chunks = useRef([]); const stream = useRef(null); const timer = useRef(null);
  const supported = typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && pickType() !== null;
  const cleanup = () => { clearTimeout(timer.current); stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => cleanup, []);
  const stop = () => { if (rec.current && rec.current.state === "recording") rec.current.stop(); };
  const start = async () => {
    setErr("");
    try { stream.current = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { setErr("The Hub can't use the microphone. Allow the microphone for this site and try again."); return; }
    const type = pickType();
    const r = new MediaRecorder(stream.current, type ? { mimeType: type } : undefined);
    chunks.current = [];
    r.ondataavailable = (e) => { if (e.data && e.data.size) chunks.current.push(e.data); };
    r.onstop = async () => {
      cleanup();
      const mime = (r.mimeType || type || "audio/webm").split(";")[0];
      const blob = new Blob(chunks.current, { type: mime });
      if (!blob.size) { setState("idle"); return; }
      setLocalUrl(URL.createObjectURL(blob));
      const ext = mime.includes("mp4") || mime.includes("aac") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
      setState("saving");
      try {
        const meta = await uploadAttachment(new File([blob], `Speaking ${Date.now()}.${ext}`, { type: mime }), "brightpath");
        await onSaved(meta);
        setState("done");
      } catch { setErr("The recording couldn't be saved. You can still listen to it here."); setState("done"); }
    };
    rec.current = r; r.start(); setState("recording");
    timer.current = setTimeout(stop, 30000);
  };
  if (!supported) return <p style={small}>Voice recording isn't available in this browser. Say it out loud to an adult.</p>;
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {state !== "recording" && state !== "saving" && (
          <button type="button" style={{ ...primaryBtn, display: "inline-flex", alignItems: "center", gap: 8, minHeight: 48, fontSize: 16 }} onClick={start}>
            <Mic size={20} /> {state === "done" ? "Record again" : "Record my voice"}
          </button>
        )}
        {state === "recording" && (
          <button type="button" style={{ ...primaryBtn, background: COLORS.bad, display: "inline-flex", alignItems: "center", gap: 8, minHeight: 48, fontSize: 16 }} onClick={stop}>
            <Square size={16} fill="#fff" /> Stop
          </button>
        )}
        {state === "saving" && <span style={{ ...small, display: "inline-flex", alignItems: "center", gap: 6 }}><Loader2 size={16} className="bsf-spin" /> Saving…</span>}
      </div>
      {localUrl && (
        <div>
          <div style={small}>Your voice:</div>
          <audio controls src={localUrl} style={{ height: 40, maxWidth: "100%" }} />
        </div>
      )}
      {err && <p className="bsf-formerror">{err}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pictures for questions

function Visual({ v }) {
  if (!v || !v.type) return null;
  if (v.type === "row") {
    return (
      <div role="img" aria-label="A row of pictures" style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", margin: "6px 0 14px" }}>
        {(v.items || []).slice(0, 12).map((name, n) => {
          const Icon = ICONS[name];
          return (
            <span key={n} style={{ width: 54, height: 54, borderRadius: 12, border: `2px ${name === "?" ? "dashed" : "solid"} ${COLORS.line}`, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 700, color: COLORS.brand }}>
              {Icon ? <Icon size={32} color={COLORS.brand} aria-hidden="true" /> : name === "?" ? "?" : null}
            </span>
          );
        })}
      </div>
    );
  }
  if (v.type === "icon") {
    const Icon = ICONS[v.name];
    return Icon ? <div style={{ display: "flex", justifyContent: "center", margin: "6px 0 14px" }}><Icon size={96} strokeWidth={1.6} color={COLORS.brand} aria-hidden="true" /></div> : null;
  }
  if (v.type === "bar") {
    const parts = Math.max(1, Math.min(12, v.parts | 0)), shaded = Math.max(0, Math.min(parts, v.shaded | 0));
    const w = 100 / parts;
    return (
      <svg role="img" aria-label={`A bar in ${parts} equal parts, ${shaded} shaded`} viewBox="0 0 400 90" style={{ width: "100%", maxWidth: 420, display: "block", margin: "6px auto 14px" }}>
        {Array.from({ length: parts }).map((_, i) => (
          <rect key={i} x={i * w * 4 + 2} y={2} width={w * 4 - 4} height={86} rx={6}
            fill={i < shaded ? COLORS.brand : "#fff"} stroke={i < shaded ? COLORS.brand : "#B9B2AE"} strokeWidth={2} />
        ))}
      </svg>
    );
  }
  if (v.type === "array") {
    const rows = Math.max(1, Math.min(10, v.rows | 0)), cols = Math.max(1, Math.min(10, v.cols | 0));
    const size = 34;
    return (
      <svg role="img" aria-label={`${rows} rows of ${cols} dots`} viewBox={`0 0 ${cols * size} ${rows * size}`} style={{ width: Math.min(cols * 40, 360), maxWidth: "100%", display: "block", margin: "6px auto 14px" }}>
        {Array.from({ length: rows }).flatMap((_, r) => Array.from({ length: cols }).map((__, c) => (
          <circle key={`${r}-${c}`} cx={c * size + size / 2} cy={r * size + size / 2} r={size / 2 - 6} fill={COLORS.brand} />
        )))}
      </svg>
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// The practice player

// The steps to solve a math problem (Myri, 27 Dec 2026): always there in math, spelled out for word problems.
const STEPS = [
  ["Understand", "What do I know? What must I find?"],
  ["Plan", "Which operation or drawing will help me?"],
  ["Solve", "Work it out, one step at a time."],
  ["Check", "Does my answer make sense?"]
];
export function MathSteps({ wordProblem }) {
  return (
    <div style={{ background: COLORS.infoBg, color: COLORS.info, borderRadius: 12, padding: "10px 12px", marginBottom: 14, fontSize: 14 }}>
      {wordProblem && <strong style={{ display: "block", marginBottom: 6 }}>Word problem: follow the steps</strong>}
      <ol aria-label="Steps to solve a math problem" style={{ listStyle: "none", margin: 0, padding: 0, display: wordProblem ? "grid" : "flex", flexWrap: "wrap", gap: wordProblem ? 6 : "4px 14px" }}>
        {STEPS.map(([name, text], n) => <li key={name}><strong>{n + 1}. {name}</strong>{wordProblem ? `: ${text}` : ""}</li>)}
      </ol>
    </div>
  );
}

const choiceBtn = { minHeight: 60, border: `2px solid ${COLORS.line}`, borderRadius: 14, background: "#fff", padding: "10px 14px", fontSize: 18, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: COLORS.ink, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, textAlign: "center" };

export function Player({ hubStudentId, skill, assignment, count, onClose, parentFr, young }) {
  const [set, setSet] = useState(null);
  const [err, setErr] = useState("");
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState("");
  const [paper, setPaper] = useState(false);
  const [hint, setHint] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [score, setScore] = useState({ right: 0, marked: 0 });
  const [status, setStatus] = useState(null);
  const [said, setSaid] = useState(false);
  const started = useRef(Date.now());
  const answerRef = useRef(null);
  const [nativeKb, setNativeKb] = useState(false);
  const [retry, setRetry] = useState(null);       // { left } after a wrong try that is not the last
  const [wrongIds, setWrongIds] = useState([]);   // choices already tried
  const [inked, setInked] = useState(false);      // something written on the work area
  const padRef = useRef(null);

  useEffect(() => {
    let live = true;
    supabase.rpc("bp_start", { p_hub_student: hubStudentId, p_skill: skill.id, p_count: count || 8, p_assignment: assignment || null })
      .then(({ data, error }) => {
        if (!live) return;
        if (error) setErr(error.message || "Could not start");
        else setSet(data);
      });
    return () => { live = false; };
  }, [hubStudentId, skill.id, assignment, count]);

  const items = set?.items || [];
  const item = items[i];
  const finished = set && i >= items.length;
  const needsWork = item?.show_work && item.kind !== "say" && item.kind !== "listen";
  const anyWork = items.some((x) => x.show_work && x.kind !== "say" && x.kind !== "listen");

  useEffect(() => {
    setAnswer(""); setPaper(false); setHint(null); setResult(null); setSaid(false); setRetry(null); setWrongIds([]); setInked(false);
    started.current = Date.now();
    if (item?.audio_text && item.kind !== "say") setTimeout(() => speak(item.audio_text, false), 250);
  }, [i, set]); // eslint-disable-line react-hooks/exhaustive-deps

  const seconds = () => Math.min(1800, Math.round((Date.now() - started.current) / 1000));

  const check = async (value) => {
    const v = value ?? answer;
    if (busy || result) return;
    setBusy(true);
    // The work written on the screen goes with the answer, so the teacher sees the steps.
    let work = null;
    try {
      if (padRef.current?.hasInk()) {
        const blob = await padRef.current.toBlob();
        if (blob) {
          const meta = await uploadAttachment(new File([blob], `Work ${Date.now()}.png`, { type: "image/png" }), "brightpath");
          work = { path: meta.path, name: meta.name, type: "image/png" };
        }
      }
    } catch { work = null; }
    const { data, error } = await supabase.rpc("bp_answer", { p_session: set.session_id, p_item: item.id, p_answer: String(v), p_used_hint: hint !== null, p_seconds: seconds(), p_work: work });
    setBusy(false);
    if (error) { setErr(error.message || "Could not check the answer"); return; }
    setStatus(data.status);
    if (!data.final) {
      // Wrong, with tries left: try again (the right answer stays hidden).
      setRetry({ left: data.tries_left, given: String(v) });
      if (item.kind === "choice" || item.kind === "listen") setWrongIds((w) => [...w, String(v)]);
      setAnswer("");
      return;
    }
    setRetry(null);
    setResult({ ...data, given: String(v) });
    if (data.correct !== null && data.correct !== undefined) setScore((s) => ({ right: s.right + (data.correct ? 1 : 0), marked: s.marked + 1, first: (s.first || 0) + (data.correct && data.try === 1 ? 1 : 0) }));
  };

  const showHint = async () => {
    const { data } = await supabase.rpc("bp_hint", { p_session: set.session_id, p_item: item.id });
    setHint(data || "Read the question again slowly. What is it asking you to find?");
  };

  const subj = subjectOf(skill.subject);
  const header = (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
      <button style={{ ...ghostBtn, display: "inline-flex", alignItems: "center", gap: 6 }} onClick={onClose}><ArrowLeft size={16} /> {parentFr ? "Retour" : "Back"}</button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={small}>{subj.label}</div>
        <strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{skill.title}</strong>
      </div>
      {set && !finished && <span style={{ ...small, fontWeight: 600 }}>{i + 1} of {items.length}</span>}
    </div>
  );

  if (err) return <>{header}<section style={card}><p className="bsf-formerror" style={{ margin: 0 }}>{err}</p></section></>;
  if (!set) return <>{header}<p className="bsf-muted">Getting your questions ready…</p></>;
  if (items.length === 0) return <>{header}<section style={card}><p style={{ margin: 0 }}>There are no questions for this skill yet.</p></section></>;
  if (finished) return <>{header}<Finish set={set} score={score} status={status} anyWork={anyWork} onClose={onClose} /></>;

  const correctLabels = result ? (item.choices.length ? item.choices.filter((c) => (result.answer || []).includes(c.id)).map((c) => c.label) : (result.answer || []).slice(0, 1)) : [];
  const canCheck = !busy && !result && (!needsWork || paper || inked) && String(answer).trim() !== "";

  return (
    <>
      {header}
      <div style={{ height: 8, background: COLORS.neutralBg, borderRadius: 6, overflow: "hidden", marginBottom: 14 }}>
        <div style={{ width: `${Math.round((i / items.length) * 100)}%`, height: "100%", background: subj.color }} />
      </div>
      <section style={{ ...card, padding: 20 }}>
        {skill.subject === "math" && <MathSteps wordProblem={!!item.word_problem} />}
        {needsWork && (
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start", background: COLORS.warnBg, color: "#6B4700", borderRadius: 12, padding: "10px 12px", marginBottom: 14, fontSize: 14 }}>
            <PenLine size={18} style={{ flex: "none", marginTop: 1 }} />
            <span><strong>Show your work.</strong> Write every step in the work area below, or on paper, before you answer.</span>
          </div>
        )}
        <h2 style={{ margin: "0 0 12px", fontSize: 21, lineHeight: 1.35, fontWeight: 600, whiteSpace: "pre-line" }}>{item.prompt}</h2>
        <Visual v={item.visual} />
        {(young || (skill.code || "").startsWith("ESL.B.")) && canSpeak() && (
          <button type="button" onClick={() => speak(readAloudText(item, skill.subject), false)}
            style={{ ...ghostBtn, minHeight: 40, display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <Volume2 size={18} /> Read it to me
          </button>
        )}
        {item.audio_text && <div style={{ marginBottom: 14 }}><ListenButtons text={item.audio_text} /></div>}

        {(item.kind === "choice" || item.kind === "listen") && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
            {item.choices.map((c) => {
              const Icon = c.icon && ICONS[c.icon];
              const chosen = answer === c.id;
              const isRight = result && (result.answer || []).includes(c.id);
              const border = result ? (isRight ? COLORS.ok : chosen ? COLORS.warn : COLORS.line) : chosen ? COLORS.brand : COLORS.line;
              const triedWrong = wrongIds.includes(c.id);
              const bg = result ? (isRight ? COLORS.okBg : chosen ? COLORS.warnBg : "#fff") : triedWrong ? COLORS.neutralBg : chosen ? COLORS.tint : "#fff";
              return (
                <div key={c.id} style={{ display: "grid", gap: 6 }}>
                  <button type="button" disabled={!!result || wrongIds.includes(c.id)} onClick={() => setAnswer(c.id)}
                    style={{ ...choiceBtn, borderColor: border, background: bg, flexDirection: Icon ? "column" : "row", fontSize: c.label.length > 24 ? 15 : 18 }}>
                    {Icon && <Icon size={34} aria-hidden="true" />}
                    <span>{c.label}</span>
                  </button>
                  {c.speak && canSpeak() && (
                    <button type="button" aria-label={`Hear ${c.label}`} onClick={() => speak(c.label, false)}
                      style={{ ...ghostBtn, minHeight: 38, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                      <Volume2 size={16} /> Hear it
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {(item.kind === "number" || item.kind === "text") && (
          <>
            <input ref={answerRef} value={answer} disabled={!!result} onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && canCheck) check(); }}
              inputMode={skill.subject === "math" && !nativeKb ? "none" : item.kind === "number" ? "decimal" : "text"} autoComplete="off" autoCapitalize="off" spellCheck={false}
              aria-label="Your answer" placeholder="Your answer"
              style={{ ...input, fontSize: 22, minHeight: 56, maxWidth: 360, fontWeight: 600 }} />
            {skill.subject === "math" && !result && (
              <MathKeys kind={item.kind} native={nativeKb} setNative={(v) => { setNativeKb(v); setTimeout(() => answerRef.current?.focus(), 0); }}
                onBack={() => {
                  const el = answerRef.current;
                  const at = el && typeof el.selectionStart === "number" ? el.selectionStart : answer.length;
                  const end = el && typeof el.selectionEnd === "number" ? el.selectionEnd : at;
                  const from = end > at ? at : Math.max(0, at - 1);
                  setAnswer(answer.slice(0, from) + answer.slice(end));
                  setTimeout(() => { try { el?.setSelectionRange(from, from); } catch {} }, 0);
                }}
                onClear={() => setAnswer("")}
                onKey={(k) => {
                const el = answerRef.current;
                const at = el && typeof el.selectionStart === "number" ? el.selectionStart : answer.length;
                const end = el && typeof el.selectionEnd === "number" ? el.selectionEnd : at;
                const next = answer.slice(0, at) + k + answer.slice(end);
                setAnswer(next);
                setTimeout(() => { try { el?.focus(); el?.setSelectionRange(at + k.length, at + k.length); } catch {} }, 0);
              }} />
            )}
          </>
        )}
        {item.kind === "say" && (
          <SayRecorder onSaved={async (meta) => {
            await supabase.rpc("bp_add_voice", { p_session: set.session_id, p_item: item.id, p_file: { path: meta.path, name: meta.name, type: meta.type } });
            setSaid(true);
          }} />
        )}

        {needsWork && (
          <WorkPad key={item.id} ref={padRef} locked={!!result} onInk={setInked} />
        )}
        {needsWork && !result && !inked && (
          <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, fontSize: 15, cursor: "pointer" }}>
            <input type="checkbox" checked={paper} onChange={(e) => setPaper(e.target.checked)} style={{ width: 22, height: 22 }} />
            I wrote my work on paper
          </label>
        )}
        {retry && !result && (
          <div role="status" style={{ display: "flex", gap: 10, background: COLORS.warnBg, color: "#6B4700", borderRadius: 12, padding: "10px 12px", marginTop: 14, fontSize: 15 }}>
            <XCircle size={18} style={{ flex: "none", marginTop: 2 }} />
            <span><strong>Not yet.</strong> {skill.subject === "math" ? "Go back through the steps: Understand, Plan, Solve, Check." : "Check your work and try again."} {retry.left === 1 ? "1 try left." : `${retry.left} tries left.`}{item.hint && hint === null ? " You can also ask for a hint." : ""}</span>
          </div>
        )}

        {hint && !result && (
          <div style={{ display: "flex", gap: 10, background: COLORS.infoBg, color: COLORS.info, borderRadius: 12, padding: "10px 12px", marginTop: 14, fontSize: 15 }}>
            <Lightbulb size={18} style={{ flex: "none", marginTop: 2 }} /> <span>{hint}</span>
          </div>
        )}

        {result && result.correct !== null && result.correct !== undefined && (
          <div role="status" style={{ background: result.correct ? COLORS.okBg : COLORS.warnBg, color: result.correct ? "#1F5C3A" : "#6B4700", borderRadius: 12, padding: "12px 14px", marginTop: 14, fontSize: 15, lineHeight: 1.5 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, marginBottom: 4 }}>
              {result.correct ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
              {result.correct ? "Correct." : `Not yet. The answer is ${correctLabels[0] || ""}.`}
            </div>
            {result.explanation && <div><strong>How to solve it: </strong>{result.explanation}</div>}
            {needsWork && !result.correct && <div style={{ marginTop: 6 }}>Look at your work: find the step where it is different and fix it.</div>}
          </div>
        )}
        {result && item.kind === "say" && result.explanation && (
          <div role="status" style={{ background: COLORS.infoBg, color: COLORS.info, borderRadius: 12, padding: "12px 14px", marginTop: 14, fontSize: 15 }}>{result.explanation}</div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10, marginTop: 18 }}>
          {!result && item.hint && item.kind !== "say"
            ? <button type="button" style={{ ...ghostBtn, display: "inline-flex", alignItems: "center", gap: 6, minHeight: 46 }} onClick={showHint} disabled={hint !== null}><Lightbulb size={16} /> {hint ? "Hint shown" : "Show me a hint"}</button>
            : <span />}
          {!result && item.kind !== "say" && <button type="button" style={{ ...primaryBtn, minHeight: 46, padding: "10px 22px", opacity: canCheck ? 1 : 0.5 }} disabled={!canCheck} onClick={() => check()}>{busy ? "Checking…" : "Check"}</button>}
          {!result && item.kind === "say" && <button type="button" style={{ ...primaryBtn, minHeight: 46, padding: "10px 22px" }} onClick={() => check(said ? "recorded" : "skipped")}>{said ? "Done" : "Skip"}</button>}
          {result && <button type="button" style={{ ...primaryBtn, minHeight: 46, padding: "10px 22px" }} onClick={() => setI(i + 1)}>{i + 1 < items.length ? "Next question" : "Finish"}</button>}
        </div>
        {needsWork && !result && !paper && !inked && String(answer).trim() !== "" && <p style={{ ...small, margin: "8px 0 0", textAlign: "right" }}>Write your work in the work area, or tick "I wrote my work on paper", to check your answer.</p>}
      </section>
    </>
  );
}

// Work area (Myri, 20 Dec 2026): squared paper under each math question where students write their steps
// with a finger, a stylus or the mouse. Pen, eraser, undo, clear, bigger. The picture is saved with the
// answer so the teacher sees the work.
const WorkPad = forwardRef(function WorkPad({ locked, onInk }, ref) {
  const box = useRef(null);
  const cv = useRef(null);
  const strokes = useRef([]);
  const current = useRef(null);
  const [tool, setTool] = useState("pen");
  const [big, setBig] = useState(false);
  const [, force] = useState(0);
  const H = big ? 520 : 300;
  const GRID = 24;

  const paint = (ctx, w, h, withPaper) => {
    ctx.clearRect(0, 0, w, h);
    if (withPaper) {
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#E3E8EE"; ctx.lineWidth = 1;
      for (let x = GRID; x < w; x += GRID) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke(); }
      for (let y = GRID; y < h; y += GRID) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke(); }
    }
    for (const st of strokes.current) {
      if (st.pts.length === 0) continue;
      ctx.save();
      ctx.globalCompositeOperation = st.erase && !withPaper ? "destination-out" : "source-over";
      ctx.strokeStyle = st.erase ? "#fff" : "#1B2A4A";
      ctx.lineWidth = st.erase ? 22 : 3;
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(st.pts[0][0], st.pts[0][1]);
      for (const [x, y] of st.pts.slice(1)) ctx.lineTo(x, y);
      if (st.pts.length === 1) ctx.lineTo(st.pts[0][0] + 0.1, st.pts[0][1]);
      ctx.stroke();
      ctx.restore();
    }
  };
  const redraw = () => {
    const c = cv.current; if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const w = box.current.clientWidth;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(H * dpr); }
    c.style.width = `${w}px`; c.style.height = `${H}px`;
    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx, w, H, false);
  };
  useEffect(() => {
    redraw();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(redraw) : null;
    ro?.observe(box.current);
    return () => ro?.disconnect();
  }, [big]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasInk = () => strokes.current.some((st) => !st.erase && st.pts.length > 0);
  useImperativeHandle(ref, () => ({
    hasInk,
    toBlob: () => new Promise((resolve) => {
      const w = box.current.clientWidth;
      const out = document.createElement("canvas");
      out.width = w; out.height = H;
      paint(out.getContext("2d"), w, H, true);
      out.toBlob((b) => resolve(b), "image/png");
    })
  }));
  const pos = (e) => { const r = cv.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e) => {
    if (locked) return;
    e.preventDefault();
    cv.current.setPointerCapture?.(e.pointerId);
    current.current = { erase: tool === "eraser", pts: [pos(e)] };
    strokes.current.push(current.current);
    redraw();
  };
  const move = (e) => { if (!current.current) return; e.preventDefault(); current.current.pts.push(pos(e)); redraw(); };
  const up = () => { if (!current.current) return; current.current = null; onInk?.(hasInk()); force((n) => n + 1); };
  const undo = () => { strokes.current.pop(); redraw(); onInk?.(hasInk()); force((n) => n + 1); };
  const clear = () => { if (!strokes.current.length || window.confirm("Clear all your work?")) { strokes.current = []; redraw(); onInk?.(false); force((n) => n + 1); } };
  const tb = (on) => ({ ...(on ? chipOn : chip), minHeight: 38, display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px" });

  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 6 }}>
        <strong style={{ fontSize: 14, marginRight: 4 }}>My work</strong>
        {!locked && <>
          <button type="button" style={tb(tool === "pen")} onClick={() => setTool("pen")}><PenLine size={16} /> Pen</button>
          <button type="button" style={tb(tool === "eraser")} onClick={() => setTool("eraser")}><EraserIcon size={16} /> Eraser</button>
          <button type="button" style={tb(false)} onClick={undo} disabled={!strokes.current.length}><Undo2 size={16} /> Undo</button>
          <button type="button" style={tb(false)} onClick={clear}><Trash2 size={16} /> Clear</button>
        </>}
        <button type="button" style={{ ...tb(false), marginLeft: "auto" }} onClick={() => setBig(!big)} aria-label={big ? "Smaller work area" : "Bigger work area"}>
          {big ? <Minimize2 size={16} /> : <Maximize2 size={16} />} {big ? "Smaller" : "Bigger"}
        </button>
      </div>
      <div ref={box} style={{ position: "relative", width: "100%", height: H, borderRadius: 12, border: `1px solid ${COLORS.line}`, overflow: "hidden",
        backgroundColor: "#fff", backgroundImage: "linear-gradient(#E3E8EE 1px, transparent 1px), linear-gradient(90deg, #E3E8EE 1px, transparent 1px)", backgroundSize: `${GRID}px ${GRID}px` }}>
        <canvas ref={cv} aria-label="Work area: write your steps here" role="img"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
          style={{ display: "block", touchAction: "none", cursor: locked ? "default" : tool === "eraser" ? "cell" : "crosshair" }} />
      </div>
    </div>
  );
});

// Math keyboard (Myri, 20 Dec 2026): everything students need to write a math answer, above all in
// Grades 6-7: numbers, letters for variables, operations, powers, roots, fractions, percent, inequalities.
// "Use my keyboard" switches back to the phone's own keyboard.
const PADS = {
  "123": [["7", "8", "9", "+", "−"], ["4", "5", "6", "×", "÷"], ["1", "2", "3", "/", "="], ["0", ".", ",", "(", ")"]],
  "abc": [["x", "y", "z", "n", "m"], ["a", "b", "c", "k", "p"], ["q", "r", "s", "t", "w"], ["h", "l", "d", "v", "e"]],
  "f(x)": [["²", "³", "^", "√", "π"], ["%", "°", "|", "±", "≈"], ["<", ">", "≤", "≥", "≠"], ["[", "]", ":", "∞", "!"]]
};
const KEY_NAMES = { "−": "minus", "×": "times", "÷": "divided by", "/": "fraction bar", "²": "squared", "³": "cubed", "^": "power", "√": "square root", "π": "pi", "|": "absolute value", "±": "plus or minus", "≈": "about equal", "≤": "less than or equal", "≥": "greater than or equal", "≠": "not equal", "°": "degrees", "∞": "infinity" };
function MathKeys({ kind, onKey, onBack, onClear, native, setNative }) {
  const [pad, setPad] = useState("123");
  const tabs = kind === "number" ? ["123"] : ["123", "abc", "f(x)"];
  const rows = kind === "number" ? [["7", "8", "9"], ["4", "5", "6"], ["1", "2", "3"], ["−", "0", "."]] : PADS[pad];
  const k = { minHeight: 46, border: `1px solid ${COLORS.line}`, borderRadius: 10, background: "#fff", fontSize: 20, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: COLORS.ink, padding: 0 };
  return (
    <div style={{ marginTop: 10, background: COLORS.surface2, borderRadius: 14, padding: 10, maxWidth: 420 }}>
      <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap", alignItems: "center" }}>
        {tabs.map((t) => (
          <button key={t} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setPad(t)}
            style={{ ...(pad === t ? chipOn : chip), minHeight: 34, padding: "4px 12px" }}>{t}</button>
        ))}
        <button type="button" onClick={() => setNative(!native)} style={{ ...ghostBtn, minHeight: 34, padding: "4px 10px", marginLeft: "auto", fontSize: 12 }}>
          {native ? "Hide my keyboard" : "Use my keyboard"}
        </button>
      </div>
      <div role="group" aria-label="Math keyboard" style={{ display: "grid", gridTemplateColumns: `repeat(${rows[0].length}, 1fr)`, gap: 6 }}>
        {rows.flat().map((x, i) => (
          <button key={`${pad}-${i}`} type="button" style={k} aria-label={KEY_NAMES[x] || x} onMouseDown={(e) => e.preventDefault()} onClick={() => onKey(x === "√" ? "√(" : x === "|" ? "|" : x)}>{x}</button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: kind === "number" ? "1fr 1fr" : "2fr 1fr 1fr", gap: 6, marginTop: 6 }}>
        {kind === "text" && <button type="button" style={{ ...k, fontSize: 14 }} onMouseDown={(e) => e.preventDefault()} onClick={() => onKey(" ")}>space</button>}
        <button type="button" style={{ ...k, fontSize: 14 }} aria-label="delete" onMouseDown={(e) => e.preventDefault()} onClick={onBack}>delete</button>
        <button type="button" style={{ ...k, fontSize: 14 }} onMouseDown={(e) => e.preventDefault()} onClick={onClear}>clear</button>
      </div>
      <p style={{ ...small, margin: "8px 0 0" }}>
        {kind === "number" ? "Negative number: −5 · Decimal: 2.5 (2,5 also works)" : "Fraction: 3/4 · Mixed number: 1 3/4 (with a space) · Powers: x² or x^2 · Times: × (or nothing: 3x)"}
      </p>
    </div>
  );
}

function Finish({ set, score, status, anyWork, onClose }) {
  const [photos, setPhotos] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef(null);
  useEffect(() => { supabase.rpc("bp_finish", { p_session: set.session_id, p_photos: [] }); }, [set.session_id]);
  const add = async (files) => {
    setErr(""); setSaving(true);
    try {
      const metas = [];
      for (const f of Array.from(files || []).slice(0, 4)) {
        const m = await uploadAttachment(f, "brightpath");
        metas.push({ path: m.path, name: m.name, type: m.type });
      }
      if (metas.length) {
        const { error } = await supabase.rpc("bp_finish", { p_session: set.session_id, p_photos: metas });
        if (error) throw error;
        setPhotos((p) => [...p, ...metas]); setSaved(true);
      }
    } catch { setErr("The photo couldn't be saved. Check your connection and try again."); }
    setSaving(false);
  };
  const mastered = status === "mastered";
  return (
    <section style={{ ...card, padding: 22, textAlign: "center" }}>
      {mastered
        ? <><Milestone size={44} color={COLORS.ok} /><h2 style={{ margin: "8px 0 4px", fontSize: 24 }}>Milestone reached</h2><p style={{ margin: 0 }}>You have mastered this skill. It will come back later for review.</p></>
        : <><CheckCircle2 size={44} color={COLORS.brand} /><h2 style={{ margin: "8px 0 4px", fontSize: 24 }}>Set finished</h2><p style={{ margin: 0 }}>Keep practicing on different days to reach the milestone.</p></>}
      {score.marked > 0 && <p style={{ fontSize: 20, fontWeight: 700, margin: "14px 0 0" }}>{score.right} of {score.marked} correct</p>}
      {score.marked > 0 && <p style={{ ...small, margin: "4px 0 0" }}>{score.first || 0} right on the first try</p>}
      {anyWork && (
        <div style={{ background: COLORS.warnBg, borderRadius: 12, padding: 14, marginTop: 16, textAlign: "left" }}>
          <strong style={{ display: "flex", alignItems: "center", gap: 8 }}><PenLine size={18} /> Your work on paper</strong>
          <p style={{ margin: "4px 0 10px", fontSize: 14 }}>Take a photo of your paper so your teacher can see your steps.</p>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple style={{ display: "none" }} onChange={(e) => add(e.target.files)} />
          <button type="button" style={{ ...primaryBtn, display: "inline-flex", alignItems: "center", gap: 8 }} disabled={saving} onClick={() => fileRef.current?.click()}>
            <Camera size={18} /> {saving ? "Saving…" : photos.length ? "Add another photo" : "Take a photo of my work"}
          </button>
          {saved && <p style={{ margin: "8px 0 0", fontSize: 14, color: COLORS.ok }}>Saved. Your teacher can see it.</p>}
          {photos.length > 0 && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>{photos.map((p) => <FileThumb key={p.path} file={p} />)}</div>}
          {err && <p className="bsf-formerror">{err}</p>}
        </div>
      )}
      <button type="button" style={{ ...primaryBtn, marginTop: 18, minHeight: 46, padding: "10px 24px" }} onClick={onClose}>Back to my path</button>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Staff

function staffGrades(profile) {
  if (profile?.role === "admin") return GRADES;
  const own = [...(profile?.grades_assigned || []), ...(Array.isArray(profile?.assistant_grades) ? profile.assistant_grades : [])];
  return GRADES.filter((g) => own.includes(g));
}

function StaffBrightPath({ profile, data }) {
  const isAdmin = profile?.role === "admin";
  const [view, setView] = useState("class");
  const views = [["class", "Class progress"], ["content", isAdmin ? "Content" : "What students practice"], ...(isAdmin ? [["preview", "Try it"], ["signin", "Student sign-in"], ["settings", "Families"]] : [])];
  return (
    <div className="bsf-screen"><div style={wrap}>
      <Hero eyebrow="BrightPath" title="Every step, mastered" sub="Practice in Math and English, standard by standard. Students show their work on paper." />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {views.map(([id, l]) => <button key={id} style={view === id ? chipOn : chip} onClick={() => setView(id)}>{l}</button>)}
      </div>
      {isAdmin && <AdminStarter />}
      {view === "class" && <ClassProgress profile={profile} data={data} />}
      {view === "content" && <ContentScreen isAdmin={isAdmin} />}
      {view === "preview" && isAdmin && <Preview data={data} />}
      {view === "settings" && isAdmin && <FamiliesSwitch />}
      {view === "signin" && isAdmin && <Suspense fallback={<p className="bsf-muted">Loading…</p>}><StudentSignIn students={data?.students || []} /></Suspense>}
    </div></div>
  );
}

function ClassProgress({ profile, data }) {
  const grades = staffGrades(profile);
  const [grade, setGrade] = useState(grades.find((g) => ["Grade 2", "Grade 3", "Grade 4"].includes(g)) || grades[0]);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null);
  const [reload, setReload] = useState(0);
  const isTeacher = profile?.role === "teacher" || profile?.role === "admin";
  useEffect(() => {
    if (!grade) return;
    let live = true; setRes(null); setErr("");
    supabase.rpc("bp_class_progress", { p_grade: grade }).then(({ data: d, error }) => {
      if (!live) return;
      if (error) setErr(error.message); else setRes(d);
    });
    return () => { live = false; };
  }, [grade, reload]);
  if (!grades.length) return <p className="bsf-muted">No class is linked to your account.</p>;
  const skills = res?.skills || [];
  const bySubject = SUBJECTS.filter((s) => skills.some((k) => k.subject === s.id));

  if (open) {
    const st = (data?.students || []).find((s) => s.id === open.hub_id) || { id: open.hub_id, name: open.name, grade };
    return (
      <>
        <button style={{ ...ghostBtn, display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 12 }} onClick={() => setOpen(null)}><ArrowLeft size={16} /> {grade}</button>
        <h2 style={{ ...h2, fontSize: 20, marginBottom: 12 }}>{open.name}</h2>
        <ChildHome student={st} fr={false} audience="staff" onPractise={() => {}} />
        <StudentAnswers hubId={open.hub_id} />
      </>
    );
  }

  return (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {grades.map((g) => <button key={g} style={g === grade ? chipOn : chip} onClick={() => setGrade(g)}>{g}</button>)}
      </div>
      {err && <p className="bsf-formerror">{err}</p>}
      {!res && !err && <p className="bsf-muted">Loading…</p>}
      {res && isPreN(grade) && <><PreNStaffNote /><PreNGames fr={false} /></>}
      {res && skills.length === 0 && !isPreN(grade) && <section style={card}><p style={{ margin: 0 }}>No BrightPath practice for {grade} yet.</p></section>}
      {res && skills.length > 0 && (
        <>
          <section style={{ ...card, padding: 0, overflow: "hidden" }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, minWidth: 560 }}>
                <thead>
                  <tr style={{ background: COLORS.surface2, textAlign: "left" }}>
                    <th style={th}>Student</th>
                    {bySubject.map((s) => <th key={s.id} style={th}>{s.label} milestones</th>)}
                    <th style={th}>This week</th>
                    <th style={th}>Last practice</th>
                  </tr>
                </thead>
                <tbody>
                  {(res.students || []).map((s) => {
                    const acc = s.week_answered ? Math.round((s.week_correct / s.week_answered) * 100) : null;
                    return (
                      <tr key={s.hub_id} style={{ borderTop: `1px solid ${COLORS.line}`, cursor: "pointer" }} onClick={() => setOpen(s)}>
                        <td style={td}><button style={{ background: "none", border: "none", padding: 0, font: "inherit", fontWeight: 600, color: COLORS.brand, cursor: "pointer", textAlign: "left" }}>{s.name}</button></td>
                        {bySubject.map((sub) => {
                          const ks = skills.filter((k) => k.subject === sub.id);
                          const m = ks.filter((k) => isDone(s.statuses?.[k.id])).length;
                          return <td key={sub.id} style={td}>{m} of {ks.length}</td>;
                        })}
                        <td style={td}>{s.week_seconds ? `${minutes(s.week_seconds)}${acc !== null ? ` · ${acc}%` : ""}` : <span style={{ color: COLORS.bad, fontWeight: 600 }}>Not started</span>}</td>
                        <td style={td}>{s.last_at ? dayLabel(s.last_at) : "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          {(res.struggling || []).length > 0 && (
            <section style={card}>
              <h2 style={h2}>Needs attention</h2>
              <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                {res.struggling.map((x) => (
                  <div key={x.skill_id} style={{ background: COLORS.warnBg, borderRadius: 12, padding: "10px 12px", fontSize: 14 }}>
                    <strong>{x.code} {x.title}</strong><br />{x.below} of {x.students} students below 60% correct
                  </div>
                ))}
              </div>
            </section>
          )}
          {UPPER.includes(grade) && <EslLevels key={grade} grade={grade} students={res.students || []} canSet={isTeacher} />}
          <MostMissed grade={grade} reloadKey={reload} />
          <ClassGames grade={grade} />
          {isTeacher && <AssignBox grade={grade} skills={skills} onDone={() => setReload((n) => n + 1)} />}
        </>
      )}
    </>
  );
}
const th = { padding: "10px 12px", fontSize: 12, fontWeight: 600, color: COLORS.muted };

const answerLabel = (q, a) => {
  if (a === null || a === undefined || a === "") return "–";
  if (q.choices?.length) return q.choices.find((c) => c.id === a)?.label || a;
  return a === "recorded" ? "Recorded" : a === "skipped" ? "Skipped" : a;
};
const rightLabel = (q) => q.choices?.length ? q.choices.filter((c) => (q.answer || []).includes(c.id)).map((c) => c.label).join(" / ") : (q.answer || [])[0];

// Every question a student answered (staff only): tries, each answer given, hint, time, work.
function StudentAnswers({ hubId }) {
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState("wrong");
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    supabase.rpc("bp_student_answers", { p_hub_student: hubId, p_days: 60 }).then(({ data, error }) => {
      if (!live) return;
      if (error) setErr(error.message); else setRows(data || []);
    });
    return () => { live = false; };
  }, [hubId]);
  if (err) return <p className="bsf-formerror">{err}</p>;
  if (!rows) return <p className="bsf-muted">Loading answers…</p>;
  const list = rows.filter((q) => filter === "all" || (filter === "wrong" ? !q.first_try && q.kind !== "say" : q.kind === "say"));
  return (
    <section style={card}>
      <h2 style={h2}>Question by question</h2>
      <p style={{ ...small, margin: "4px 0 10px" }}>The last 60 days. Every answer the student gave, how many tries, and the work they wrote.</p>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        {[["wrong", `Not right the first time (${rows.filter((q) => !q.first_try && q.kind !== "say").length})`], ["all", `All (${rows.length})`], ["say", "Speaking"]].map(([id, l]) => (
          <button key={id} style={filter === id ? { ...chipOn, minHeight: 32 } : { ...chip, minHeight: 32 }} onClick={() => setFilter(id)}>{l}</button>
        ))}
      </div>
      {list.length === 0 && <p style={{ ...small, margin: 0 }}>Nothing here yet.</p>}
      <div style={{ display: "grid", gap: 8 }}>
        {list.map((q) => (
          <div key={`${q.session_id}-${q.item_id}`} style={{ border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: 12, fontSize: 14, lineHeight: 1.5 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={small}>{q.code} · {q.skill} · {dayLabel(q.at)}</span>
              {q.kind === "say" ? <span style={pill("info")}>Speaking</span>
                : <span style={pill(q.first_try ? "ok" : q.right ? "warn" : "bad")}>{q.first_try ? "Right first time" : q.right ? `Right after ${q.tries} tries` : `Not right after ${q.tries} ${q.tries === 1 ? "try" : "tries"}`}</span>}
            </div>
            <div style={{ fontWeight: 600, margin: "4px 0" }}>{q.prompt}</div>
            {q.kind !== "say" && (
              <div style={{ display: "grid", gap: 4 }}>
                {(q.given || []).map((g) => (
                  <div key={g.try} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ ...small, minWidth: 52 }}>Try {g.try}</span>
                    <strong style={{ color: g.correct ? COLORS.ok : COLORS.bad }}>{answerLabel(q, g.answer)}</strong>
                    {g.work && <FileThumb file={g.work} />}
                  </div>
                ))}
                {!q.right && <div style={small}>Right answer: <strong style={{ color: COLORS.ink }}>{rightLabel(q)}</strong></div>}
              </div>
            )}
            <div style={{ ...small, marginTop: 4 }}>{q.hint ? "Used a hint · " : ""}{minutes(q.seconds)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

// English level of each student in Grades 3-7: set by the placement check, or by the teacher (whose choice is kept).
function EslLevels({ grade, students, canSet }) {
  const [levels, setLevels] = useState(null);
  const [msg, setMsg] = useState("");
  const load = () => supabase.rpc("bp_esl_levels_for", { p_grade: grade }).then(({ data, error }) => {
    if (error) setMsg(error.message); else setLevels(data || {});
  });
  useEffect(() => { load(); }, [grade]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (hubId, level) => {
    setMsg("");
    const { error } = await supabase.rpc("bp_set_esl_level", { p_hub_student: hubId, p_level: level || null });
    setMsg(error ? `Not saved: ${error.message}` : "Saved."); load();
  };
  if (!levels) return msg ? <p className="bsf-formerror">{msg}</p> : null;
  return (
    <section style={card}>
      <h2 style={h2}>English level (ESL)</h2>
      <p style={{ ...small, margin: "4px 0 10px" }}>A short check in the ESL tab sets the level the first time. You can change it here, and your choice is kept.</p>
      <div style={{ display: "grid", gap: 8 }}>
        {students.map((s) => {
          const l = levels[s.hub_id];
          return (
            <label key={s.hub_id} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", borderTop: `1px solid ${COLORS.line}`, paddingTop: 8 }}>
              <span><strong>{s.name}</strong><span style={{ ...small, display: "block" }}>{!l ? "Check not done yet" : l.source === "staff" ? "Set by staff" : `From the check: ${l.score} of ${l.total}`}</span></span>
              <select value={l?.level || ""} disabled={!canSet} onChange={(e) => save(s.hub_id, e.target.value)} style={{ ...input, width: "auto", minWidth: 170 }}>
                <option value="">{l ? "Take the check again" : "Not set"}</option>
                {ESL_LEVELS.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </label>
          );
        })}
      </div>
      {msg && <p style={{ ...small, margin: "8px 0 0" }}>{msg}</p>}
    </section>
  );
}

// The questions a class gets wrong most on the first try, with the most common wrong answers.
function MostMissed({ grade, reloadKey }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let live = true;
    supabase.rpc("bp_class_missed", { p_grade: grade }).then(({ data }) => { if (live) setRows(data || []); });
    return () => { live = false; };
  }, [grade, reloadKey]);
  if (!rows || rows.length === 0) return null;
  return (
    <section style={card}>
      <h2 style={h2}>Questions most often missed</h2>
      <p style={{ ...small, margin: "4px 0 10px" }}>Last 60 days, first try. Useful to plan a re-teach.</p>
      <div style={{ display: "grid", gap: 8 }}>
        {rows.map((q) => (
          <div key={q.item_id} style={{ border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: 12, fontSize: 14, lineHeight: 1.5 }}>
            <div style={small}>{q.code} · {q.skill}</div>
            <div style={{ fontWeight: 600, margin: "2px 0 4px" }}>{q.prompt}</div>
            <div><strong>{q.wrong} of {q.students}</strong> students wrong on the first try · {q.avg_tries} tries on average · right answer: <strong>{rightLabel(q)}</strong></div>
            {(q.common_wrong || []).length > 0 && (
              <div style={small}>Common wrong answers: {q.common_wrong.map((w) => `${answerLabel(q, w.answer)} (${w.times})`).join(" · ")}</div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
const td = { padding: "10px 12px", verticalAlign: "top" };

function AssignBox({ grade, skills, onDone }) {
  const usable = skills.filter((k) => k.status === "approved");
  const [skill, setSkill] = useState("");
  const [due, setDue] = useState("");
  const [n, setN] = useState(8);
  const [list, setList] = useState([]);
  const [msg, setMsg] = useState("");
  const load = () => supabase.from("bp_assignments").select("id, skill_id, title, due_date, questions").contains("grades", [grade]).order("due_date", { ascending: false }).limit(10)
    .then(({ data }) => setList(data || []));
  useEffect(() => { load(); }, [grade]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    setMsg("");
    const k = usable.find((x) => x.id === skill);
    if (!k) { setMsg("Choose a standard."); return; }
    const { error } = await supabase.from("bp_assignments").insert({ skill_id: k.id, grades: [grade], title: k.title, due_date: due || null, questions: n });
    if (error) { setMsg(error.message); return; }
    setSkill(""); setDue(""); setMsg("Set. Students see it on their BrightPath."); load(); onDone?.();
  };
  const remove = async (id) => { await supabase.from("bp_assignments").delete().eq("id", id); load(); };
  return (
    <section style={card}>
      <h2 style={h2}>Set practice for {grade}</h2>
      {usable.length === 0
        ? <p style={{ ...small, margin: "8px 0 0" }}>Practice can be set once Ms Myriam has approved the standards for this class.</p>
        : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, alignItems: "end", marginTop: 6 }}>
            <label><span style={labelStyle}>Standard</span>
              <select value={skill} onChange={(e) => setSkill(e.target.value)} style={input}>
                <option value="">Choose…</option>
                {usable.map((k) => <option key={k.id} value={k.id}>{k.code} · {k.title}</option>)}
              </select>
            </label>
            <label><span style={labelStyle}>Due date</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} style={input} /></label>
            <label><span style={labelStyle}>Questions</span>
              <select value={n} onChange={(e) => setN(Number(e.target.value))} style={input}>{[5, 8, 10, 12, 15].map((x) => <option key={x} value={x}>{x}</option>)}</select>
            </label>
            <button style={primaryBtn} onClick={save}>Set practice</button>
          </div>
        )}
      {msg && <p style={{ ...small, margin: "8px 0 0" }}>{msg}</p>}
      {list.length > 0 && (
        <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
          {list.map((a) => (
            <div key={a.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, borderTop: `1px solid ${COLORS.line}`, paddingTop: 6 }}>
              <span>{a.title} · {a.questions} questions{a.due_date ? ` · due ${dayLabel(a.due_date)}` : ""}</span>
              <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => remove(a.id)}>Remove</button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Content: everyone on staff can read it; the admin approves and edits.

function ContentScreen({ isAdmin }) {
  const [skills, setSkills] = useState(null);
  const [items, setItems] = useState([]);
  const [subject, setSubject] = useState("math");
  const [grade, setGrade] = useState("all");
  const [open, setOpen] = useState(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([
      supabase.from("bp_skills").select("*").order("sort"),
      (async () => {
        const all = [];
        for (let from = 0; ; from += 1000) {
          const { data: page } = await supabase.from("bp_items").select("*").order("sort").range(from, from + 999);
          all.push(...(page || []));
          if (!page || page.length < 1000) break;
        }
        return { data: all };
      })()
    ]).then(([s, i]) => { if (live) { setSkills(s.data || []); setItems(i.data || []); } });
    return () => { live = false; };
  }, [reload]);
  if (!skills) return <p className="bsf-muted">Loading…</p>;
  // Every standard belongs to exactly one grade (Myri, 20 Dec 2026): shown grade by grade.
  const inSubject = skills.filter((s) => s.subject === subject);
  const gradesHere = GROUPS.filter((g) => inSubject.some((s) => (s.grades || [])[0] === g));
  const list = inSubject.filter((s) => grade === "all" || (s.grades || [])[0] === grade)
    .sort((a, b) => GROUPS.indexOf(a.grades?.[0]) - GROUPS.indexOf(b.grades?.[0]) || a.sort - b.sort);
  const refresh = () => setReload((n) => n + 1);

  const approveSkill = async (s) => {
    await supabase.from("bp_skills").update({ status: "approved", approved_at: new Date().toISOString() }).eq("id", s.id);
    await supabase.from("bp_items").update({ status: "approved" }).eq("skill_id", s.id).eq("status", "draft");
    refresh();
  };
  const unapproveSkill = async (s) => { await supabase.from("bp_skills").update({ status: "draft" }).eq("id", s.id); refresh(); };

  const drafts = skills.filter((s) => s.status === "draft").length;
  const approvedIds = new Set(skills.filter((s) => s.status === "approved").map((s) => s.id));
  const newQs = items.filter((i) => i.status === "draft" && approvedIds.has(i.skill_id)).length;
  return (
    <>
      {isAdmin && (drafts > 0 || newQs > 0) && (
        <section style={{ ...card, background: COLORS.warnBg, borderColor: COLORS.warnBg }}>
          <strong>
            {drafts > 0 ? `${drafts} standard${drafts === 1 ? "" : "s"} waiting for your approval.` : ""}
            {drafts > 0 && newQs > 0 ? " " : ""}
            {newQs > 0 ? `${newQs} new question${newQs === 1 ? "" : "s"} in approved standards.` : ""}
          </strong>
          <div style={{ fontSize: 14, marginTop: 4 }}>Open a standard, read the questions, edit anything you want, then tap Approve. Students only see approved questions.</div>
          {newQs > 0 && <button style={{ ...primaryBtn, marginTop: 10 }} onClick={async () => {
            if (!window.confirm(`Approve all ${newQs} new questions in the approved standards?`)) return;
            await supabase.from("bp_items").update({ status: "approved" }).eq("status", "draft").in("skill_id", [...approvedIds]);
            refresh();
          }}>Approve all {newQs} new questions</button>}
        </section>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {SUBJECTS.map((s) => <button key={s.id} style={subject === s.id ? chipOn : chip} onClick={() => { setSubject(s.id); setGrade("all"); }}>{s.label} ({skills.filter((k) => k.subject === s.id).length})</button>)}
        <button style={subject === "pren" ? chipOn : chip} onClick={() => { setSubject("pren"); setGrade("all"); }}>Pre-N games (5)</button>
      </div>
      {gradesHere.length > 1 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
          <button style={grade === "all" ? { ...chipOn, minHeight: 32 } : { ...chip, minHeight: 32 }} onClick={() => setGrade("all")}>All grades</button>
          {gradesHere.map((g) => <button key={g} style={grade === g ? { ...chipOn, minHeight: 32 } : { ...chip, minHeight: 32 }} onClick={() => setGrade(g)}>{g}</button>)}
        </div>
      )}
      {subject === "pren" && <PreNGames fr={false} />}
      {list.length === 0 && subject !== "pren" && <section style={card}><p style={{ margin: 0 }}>Nothing here yet.</p></section>}
      {list.map((s, n) => {
        const its = items.filter((i) => i.skill_id === s.id);
        const isOpen = open === s.id;
        const g = (s.grades || [])[0];
        const newGrade = n === 0 || (list[n - 1].grades || [])[0] !== g;
        return (
          <div key={s.id}>
          {newGrade && <p className="bsf-group-label" style={{ margin: "16px 0 8px" }}>{g}</p>}
          <section style={card}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
              <button style={{ flex: "1 1 240px", textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit" }} onClick={() => setOpen(isOpen ? null : s.id)}>
                <div style={{ ...small, fontWeight: 600 }}>{g} · {s.code}</div>
                <strong style={{ fontSize: 16 }}>{s.title}</strong>
                <div style={small}>{its.length} questions · {isOpen ? "tap to close" : "tap to open"}</div>
              </button>
              <span style={pill(s.status === "approved" ? "ok" : "warn")}>{s.status === "approved" ? "Approved" : "Draft"}</span>
              {isAdmin && s.status === "approved" && its.some((x) => x.status === "draft") && (
                <button style={primaryBtn} onClick={() => approveSkill(s)}>Approve {its.filter((x) => x.status === "draft").length} new questions</button>
              )}
              {isAdmin && (s.status === "approved"
                ? <button style={ghostBtn} onClick={() => unapproveSkill(s)}>Back to draft</button>
                : <button style={primaryBtn} onClick={() => approveSkill(s)}>Approve</button>)}
            </div>
            {isOpen && (
              <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                {its.map((it, n) => <ItemCard key={it.id} n={n + 1} it={it} isAdmin={isAdmin} onSaved={refresh} />)}
                {isAdmin && <NewItem skill={s} sort={its.length} onSaved={refresh} />}
              </div>
            )}
          </section>
          </div>
        );
      })}
    </>
  );
}

const KIND_LABEL = { choice: "Multiple choice", number: "Number answer", text: "Short written answer", listen: "Listen and choose", say: "Listen and say (recorded)" };

function answerText(it) {
  if (it.kind === "say") return "Not marked: the student records and compares";
  if (it.choices?.length) return it.choices.filter((c) => (it.answer || []).includes(c.id)).map((c) => c.label).join(" / ");
  return (it.answer || []).join(" or ");
}

function ItemCard({ n, it, isAdmin, onSaved }) {
  const [edit, setEdit] = useState(false);
  if (edit) return <ItemForm initial={it} onCancel={() => setEdit(false)} onSaved={() => { setEdit(false); onSaved(); }} />;
  return (
    <div style={{ border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: 12, fontSize: 14, lineHeight: 1.5 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <span style={small}>{n}. {KIND_LABEL[it.kind]} · level {it.difficulty}{it.show_work ? " · show work on paper" : ""}{it.word_problem ? " · word problem (unlocks when the student improves)" : ""}</span>
        <span style={pill(it.status === "approved" ? "ok" : "warn")}>{it.status === "approved" ? "Approved" : "Draft"}</span>
      </div>
      <div style={{ fontWeight: 600, margin: "4px 0", fontSize: 15 }}>{it.prompt}</div>
      {it.audio_text && <div style={small}>Read aloud: "{it.audio_text}" <button style={{ ...ghostBtn, minHeight: 28, padding: "2px 8px" }} onClick={() => speak(it.audio_text)}>Listen</button></div>}
      {it.visual && <Visual v={it.visual} />}
      {it.choices?.length > 0 && <div style={small}>Choices: {it.choices.map((c) => c.label).join(" · ")}</div>}
      <div><strong>Answer:</strong> {answerText(it)}</div>
      {it.hint && <div><strong>Hint:</strong> {it.hint}</div>}
      {it.explanation && <div><strong>Steps:</strong> {it.explanation}</div>}
      {isAdmin && (
        <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <button style={ghostBtn} onClick={() => setEdit(true)}>Edit</button>
          <button style={ghostBtn} onClick={async () => { await supabase.from("bp_items").update({ status: it.status === "approved" ? "draft" : "approved" }).eq("id", it.id); onSaved(); }}>{it.status === "approved" ? "Back to draft" : "Approve this question"}</button>
          <button style={ghostBtn} onClick={async () => { if (window.confirm("Delete this question?")) { await supabase.from("bp_items").delete().eq("id", it.id); onSaved(); } }}>Delete</button>
        </div>
      )}
    </div>
  );
}

function NewItem({ skill, sort, onSaved }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button style={{ ...ghostBtn, justifySelf: "start" }} onClick={() => setOpen(true)}>Add a question</button>;
  return <ItemForm initial={{ skill_id: skill.id, kind: skill.subject === "math" ? "number" : "choice", prompt: "", choices: [], answer: [], hint: "", explanation: "", difficulty: 2, show_work: skill.subject === "math", sort }} onCancel={() => setOpen(false)} onSaved={() => { setOpen(false); onSaved(); }} />;
}

// Choices are written one per line; the right one starts with "*".
function ItemForm({ initial, onCancel, onSaved }) {
  const [f, setF] = useState(() => ({
    ...initial,
    choicesText: (initial.choices || []).map((c) => `${(initial.answer || []).includes(c.id) ? "*" : ""}${c.label}`).join("\n"),
    answerText: initial.choices?.length ? "" : (initial.answer || []).join(" | ")
  }));
  const [err, setErr] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const hasChoices = f.kind === "choice" || f.kind === "listen";
  const save = async () => {
    setErr("");
    if (!f.prompt.trim()) { setErr("Write the question."); return; }
    let choices = [], answer = [];
    if (hasChoices) {
      const lines = f.choicesText.split("\n").map((l) => l.trim()).filter(Boolean);
      const old = initial.choices || [];
      choices = lines.map((l, i) => {
        const lab = l.replace(/^\*/, "").trim();
        const prev = old.find((c) => c.label === lab);
        return { id: "abcdefgh"[i], label: lab, ...(prev?.icon ? { icon: prev.icon } : {}) };
      });
      answer = lines.map((l, i) => (l.startsWith("*") ? "abcdefgh"[i] : null)).filter(Boolean);
      if (choices.length < 2 || answer.length === 0) { setErr("Write at least two choices, one per line, and put * before the right one."); return; }
    } else if (f.kind !== "say") {
      answer = f.answerText.split("|").map((x) => x.trim()).filter(Boolean);
      if (!answer.length) { setErr("Write the right answer."); return; }
    }
    const row = { skill_id: f.skill_id, kind: f.kind, prompt: f.prompt.trim(), audio_text: f.audio_text?.trim() || null, choices, answer,
      hint: f.hint?.trim() || null, explanation: f.explanation?.trim() || null, difficulty: Number(f.difficulty) || 2, show_work: !!f.show_work, sort: f.sort ?? 0, visual: f.visual || null };
    const q = initial.id ? supabase.from("bp_items").update(row).eq("id", initial.id) : supabase.from("bp_items").insert(row);
    const { error } = await q;
    if (error) { setErr(error.message); return; }
    onSaved();
  };
  return (
    <div style={{ border: `2px solid ${COLORS.brand}`, borderRadius: 12, padding: 12, display: "grid", gap: 4 }}>
      <label><span style={labelStyle}>Kind of question</span>
        <select value={f.kind} onChange={(e) => set("kind", e.target.value)} style={input}>
          {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      <label><span style={labelStyle}>Question</span><textarea value={f.prompt} onChange={(e) => set("prompt", e.target.value)} rows={2} style={{ ...input, minHeight: 60 }} /></label>
      {(f.kind === "listen" || f.kind === "say" || f.kind === "text") && (
        <label><span style={labelStyle}>Words the device reads aloud {f.kind === "text" ? "(optional)" : ""}</span><input value={f.audio_text || ""} onChange={(e) => set("audio_text", e.target.value)} style={input} /></label>
      )}
      {hasChoices && <label><span style={labelStyle}>Choices, one per line. Put * before the right one.</span><textarea value={f.choicesText} onChange={(e) => set("choicesText", e.target.value)} rows={4} style={{ ...input, minHeight: 90 }} /></label>}
      {!hasChoices && f.kind !== "say" && <label><span style={labelStyle}>Right answer (several accepted answers: separate with |)</span><input value={f.answerText} onChange={(e) => set("answerText", e.target.value)} style={input} /></label>}
      <label><span style={labelStyle}>Hint</span><input value={f.hint || ""} onChange={(e) => set("hint", e.target.value)} style={input} /></label>
      <label><span style={labelStyle}>Steps to solve it (shown after the answer)</span><textarea value={f.explanation || ""} onChange={(e) => set("explanation", e.target.value)} rows={3} style={{ ...input, minHeight: 70 }} /></label>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", marginTop: 6 }}>
        <label style={{ fontSize: 14 }}>Level <select value={f.difficulty} onChange={(e) => set("difficulty", e.target.value)} style={{ ...input, width: "auto", minHeight: 34 }}><option value={1}>1 easier</option><option value={2}>2</option><option value={3}>3 harder</option></select></label>
        <label style={{ fontSize: 14, display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={!!f.show_work} onChange={(e) => set("show_work", e.target.checked)} /> Show work on paper</label>
      </div>
      {err && <p className="bsf-formerror">{err}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button style={primaryBtn} onClick={save}>Save</button>
        <button style={ghostBtn} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

// Recognizes a question already in the database. The database returns the fields of a picture in another order
// than the file, so they are sorted first (27 Dec 2026: before this, 43 math questions were added again each time
// BrightPath was opened). The words read aloud count too: "Listen and write the word" is many different questions.
export const itemKey = (it) => {
  const visual = it.visual ? Object.keys(it.visual).sort().map((k) => [k, it.visual[k]]) : null;
  // "litre" and "liter" are the same question (American spelling since 30 Dec 2026), so none is added twice.
  return JSON.stringify([String(it.prompt || "").replace(/\blitre/g, "liter"), it.audio_text || null, visual, (it.choices || []).map((c) => c.label)]);
};

// New content packs (src/data/brightpathStarter.json) are added as drafts when the admin opens BrightPath:
// any standard in the file that is not in the database yet (same subject and code) is added with its questions.
export function AdminStarter() {
  const [state, setState] = useState("checking");
  useEffect(() => {
    let live = true;
    (async () => {
      // A standard is known by its code and grade, whatever its subject, so a standard that was moved
      // to another tab (ESL to English, 20 Dec 2026) is never added twice.
      // A few large steps, not one request per standard (28 Dec 2026: closing the page stopped the loading halfway).
      // Whatever is still missing after an interruption is added the next time.
      const { data: before, error: e0 } = await supabase.from("bp_skills").select("id, code, grades");
      if (!live || e0) return;
      const keyOf = (h) => `${h.code}|${(h.grades || [])[0]}`;
      const known = new Set((before || []).map(keyOf));
      const starter = (await import("./data/brightpathStarter.json")).default;
      const missing = starter.skills.filter((st) => !known.has(keyOf(st)));
      try {
        let have = before || [];
        if (missing.length) {
          setState("loading");
          const { error } = await supabase.from("bp_skills").upsert(missing.map(({ pack, items, ...skill }) => skill), { onConflict: "subject,code", ignoreDuplicates: true });
          if (error) throw error;
          const { data: after, error: e1 } = await supabase.from("bp_skills").select("id, code, grades");
          if (e1) throw e1;
          have = after || [];
        }
        const skillId = new globalThis.Map(have.map((h) => [keyOf(h), h.id]));
        const dbItems = [];
        for (let from = 0; ; from += 1000) {
          const { data: page, error } = await supabase.from("bp_items").select("skill_id, prompt, audio_text, visual, choices").order("id").range(from, from + 999);
          if (error || !page) throw error || new Error("No answer"); // never guess what is missing
          dbItems.push(...page);
          if (page.length < 1000) break;
        }
        // New questions for every standard, old or new (Myri, 20 Dec 2026: 20+ questions per standard).
        const haveItem = new Set(dbItems.map((it) => `${it.skill_id}|${itemKey(it)}`));
        const newItems = [];
        for (const st of starter.skills) {
          const id = skillId.get(keyOf(st));
          if (!id) continue;
          for (const { pack, ...it } of st.items || []) if (!haveItem.has(`${id}|${itemKey(it)}`)) newItems.push({ ...it, word_problem: !!it.word_problem, skill_id: id, status: "draft" });
        }
        if (missing.length === 0 && newItems.length === 0) { if (live) setState("done"); return; }
        if (live) setState("loading");
        for (let n = 0; n < newItems.length; n += 300) {
          const { error } = await supabase.from("bp_items").insert(newItems.slice(n, n + 300));
          if (error) throw error;
        }
        if (live) setState("loaded");
      } catch (e) { if (live) setState("failed"); }
    })();
    return () => { live = false; };
  }, []);
  if (state === "loaded") return <section style={{ ...card, background: COLORS.okBg, borderColor: COLORS.okBg }}><strong>New BrightPath content is ready for you to review.</strong> Open Content to read and approve it. Close and reopen BrightPath to see it.</section>;
  if (state === "loading") return <section style={{ ...card, background: COLORS.warnBg, borderColor: COLORS.warnBg }}><strong>Preparing new BrightPath content…</strong> Please stay on this page for a few seconds.</section>;
  if (state === "failed") return <p className="bsf-formerror">The new content could not be loaded. Close BrightPath and open it again.</p>;
  return null;
}

// The admin tries any student's path (answers are not counted in the student's progress).
function Preview({ data }) {
  const students = useMemo(() => (data?.students || []).filter((s) => !s.withdrawn).sort((a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade) || (a.name || "").localeCompare(b.name || "")), [data]);
  const [sid, setSid] = useState("");
  const [playing, setPlaying] = useState(null);
  const st = students.find((s) => s.id === sid);
  if (playing?.game && st) return <BrainGame student={st} game={playing.game} fr={false} onClose={() => setPlaying(null)} />;
  if (playing && st) return <Player hubStudentId={st.id} skill={playing.skill} assignment={playing.assignment} count={playing.count} young={YOUNG.includes(st.grade)} onClose={() => setPlaying(null)} />;
  return (
    <>
      <section style={card}>
        <p style={{ margin: "0 0 8px", fontSize: 14 }}>See BrightPath exactly as a student does, including draft questions. Your answers are not counted in the student's progress.</p>
        <select value={sid} onChange={(e) => setSid(e.target.value)} style={{ ...input, maxWidth: 360 }}>
          <option value="">Choose a student…</option>
          {students.map((s) => <option key={s.id} value={s.id}>{s.grade} · {s.name || [s.firstName, s.lastName].filter(Boolean).join(" ")}</option>)}
        </select>
      </section>
      {st && <ChildHome key={st.id} student={st} fr={false} audience="student" onPractise={setPlaying} />}
    </>
  );
}

function FamiliesSwitch() {
  const [on, setOn] = useState(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { supabase.from("bp_settings").select("families_on").eq("id", 1).maybeSingle().then(({ data }) => setOn(!!data?.families_on)); }, []);
  const flip = async () => {
    const next = !on;
    if (next && !window.confirm("Open BrightPath to all parents and students? They will see the approved standards only.")) return;
    const { error } = await supabase.from("bp_settings").update({ families_on: next, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) { setMsg(error.message); return; }
    setOn(next); setMsg(next ? "BrightPath is open to families." : "BrightPath is hidden from families.");
  };
  if (on === null) return <p className="bsf-muted">Loading…</p>;
  return (
    <section style={card}>
      <h2 style={h2}>Families</h2>
      <p style={{ fontSize: 14, margin: "6px 0 12px" }}>
        {on ? "Parents and students can see BrightPath now (approved standards only)." : "BrightPath is hidden from parents and students. Staff can already use it. Open it when you have approved the content."}
      </p>
      <button style={on ? ghostBtn : primaryBtn} onClick={flip}>{on ? "Hide from families" : "Open BrightPath to families"}</button>
      {msg && <p style={{ ...small, margin: "8px 0 0" }}>{msg}</p>}
    </section>
  );
}
