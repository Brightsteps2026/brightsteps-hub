// BrightPath Brain games (Myri, 21 Dec 2026): "it has to be fun".
// Four real games, each with 6 levels, stars and a best score to beat:
//   Memory match · Copy the pattern · Number puzzles (Mini Sudoku, Make the target) · 60-second challenge.
// Just for fun: scores are saved (bp_game_scores) but never count toward milestones. Teachers see who played.
// Content follows the student's age band: little (Pre-N–KG), young (Grades 1–2), middle (3–5), upper (6–8).
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Star, Volume2, VolumeX, Music, Timer, Trophy, Lock, RotateCcw, Delete,
  Sun, Moon, Fish, Dog, Cat, Heart, Leaf, Rabbit, Gift, Ship, Shell, Cherry, Bell, Cake, Bike, Apple, Car, Bird, Flower2, TreePine
} from "lucide-react";
import { supabase } from "./lib/supabaseClient";
import { startMusic } from "./lib/funnyMusic";
import { sayAloud, playbackMode } from "./lib/sound";
import { COLORS, card as cardToken, primaryBtn, ghostBtn, pill } from "./ui/tokens";

const card = { ...cardToken, marginBottom: 14 };
const small = { fontSize: 13, color: COLORS.muted };
const GREEN = COLORS.ok;
const LEVELS = 6;

export function bandOf(grade) {
  if (["Pre-N", "PreK", "Kindergarten"].includes(grade)) return "little";
  if (["Grade 1", "Grade 2"].includes(grade)) return "young";
  if (["Grade 3", "Grade 4", "Grade 5"].includes(grade)) return "middle";
  return "upper";
}

const T = {
  en: {
    games: "Brain games", fun: "Just for fun: beat your best score!", play: "Play", level: "Level", best: "Best", locked: "Win 1 star in the level before",
    back: "Back to games", again: "Play again", next: "Next level", newBest: "New best score!", score: "Score", time: "Time", moves: "Moves",
    memory: "Memory match", memoryHow: "Turn over two cards. Find all the pairs!",
    pattern: "Copy the pattern", patternHow: "Watch the lights, then tap them in the same order. Each round adds one more!",
    sudoku: "Mini Sudoku", sudokuHow: "Every row, column and box has each number once.",
    target: "Make the target", targetHow: "Use the numbers and signs to make the target number.",
    targetYoung: "Tap two numbers that add up to the target.",
    sprint: "60-second challenge", sprintHow: "Answer as many as you can in 60 seconds. Keep a streak for bonus points!",
    puzzles: "Number puzzles", start: "Start", watch: "Watch…", yourTurn: "Your turn!", oops: "Oops! The pattern was different.",
    round: "Round", skip: "Skip", check: "Check", clear: "Clear", solved: "Solved!", notYet: "Not yet. Try again!", streak: "Streak", done: "Time's up!",
    listen: "Listen", music: "Music", on: "on", off: "off"
  },
  fr: {
    games: "Jeux de réflexion", fun: "Juste pour le plaisir : bats ton meilleur score !", play: "Jouer", level: "Niveau", best: "Record", locked: "Gagne 1 étoile au niveau d'avant",
    back: "Retour aux jeux", again: "Rejouer", next: "Niveau suivant", newBest: "Nouveau record !", score: "Score", time: "Temps", moves: "Coups",
    memory: "Mémoire", memoryHow: "Retourne deux cartes. Trouve toutes les paires !",
    pattern: "Copie la séquence", patternHow: "Regarde les lumières, puis touche-les dans le même ordre. Une de plus à chaque tour !",
    sudoku: "Mini Sudoku", sudokuHow: "Chaque ligne, colonne et case contient chaque nombre une fois.",
    target: "Atteins la cible", targetHow: "Utilise les nombres et les signes pour obtenir le nombre cible.",
    targetYoung: "Touche deux nombres dont la somme fait la cible.",
    sprint: "Défi 60 secondes", sprintHow: "Réponds au plus de questions possible en 60 secondes. Enchaîne les bonnes réponses pour des points en plus !",
    puzzles: "Énigmes de nombres", start: "Commencer", watch: "Regarde…", yourTurn: "À toi !", oops: "Oups ! La séquence était différente.",
    round: "Tour", skip: "Passer", check: "Vérifier", clear: "Effacer", solved: "Réussi !", notYet: "Pas encore. Réessaie !", streak: "Série", done: "Temps écoulé !",
    listen: "Écouter", music: "Musique", on: "activée", off: "coupée"
  }
};

// ---------------------------------------------------------------- helpers
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const speak = (text, fr) => sayAloud(text, { lang: fr ? "fr-FR" : "en-US", rate: 0.9 });

// Short sounds made in the browser; muted state remembered on this device.
function useSound() {
  const ctx = useRef(null);
  useEffect(() => { const end = playbackMode(); return () => { end(); ctx.current?.close?.().catch(() => {}); ctx.current = null; }; }, []);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem("bp-games-muted") === "1"; } catch { return false; } });
  const toggle = () => setMuted((m) => { try { localStorage.setItem("bp-games-muted", m ? "0" : "1"); } catch { /* */ } return !m; });
  const tone = (freq, ms = 160, type = "sine", vol = 0.12) => {
    if (muted) return;
    try {
      ctx.current = ctx.current || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.current.state !== "running") ctx.current.resume().catch(() => {});
      const c = ctx.current, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol;
      o.connect(g); g.connect(c.destination);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + ms / 1000);
      o.start(); o.stop(c.currentTime + ms / 1000);
    } catch { /* no audio */ }
  };
  return {
    muted, toggle, tone,
    good: () => { tone(660, 110); setTimeout(() => tone(880, 140), 90); },
    bad: () => tone(180, 260, "square", 0.06),
    win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 180), i * 120))
  };
}

// Funny music for Pre-N to Grade 2 (Myri, 22 Dec 2026). On to start with; the choice is remembered on this device.
export function useMusic(available, playing, volume) {
  const [on, setOn] = useState(() => { try { return localStorage.getItem("bp-games-music") !== "0"; } catch { return true; } });
  const toggle = () => setOn((v) => { try { localStorage.setItem("bp-games-music", v ? "0" : "1"); } catch { /* */ } return !v; });
  const active = available && playing && on;
  useEffect(() => {
    if (!active) return;
    let m = null;
    try { m = startMusic(volume); } catch { /* no audio */ }
    return () => m?.stop();
  }, [active, volume]);
  return { on, toggle };
}

function useTimer(running) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return [secs, setSecs];
}

function Stars({ n, size = 22 }) {
  return (
    <span style={{ display: "inline-flex", gap: 2 }} aria-label={`${n} of 3 stars`}>
      {[1, 2, 3].map((i) => <Star key={i} size={size} fill={i <= n ? "#F2B705" : "none"} color={i <= n ? "#F2B705" : COLORS.line} />)}
    </span>
  );
}

// ---------------------------------------------------------------- menu (inside the Brain games tab)
export function BrainGamesMenu({ student, fr, onPlay }) {
  const L = fr ? T.fr : T.en;
  const band = bandOf(student.grade);
  const [bests, setBests] = useState({});
  useEffect(() => {
    let live = true;
    supabase.rpc("bp_game_bests", { p_hub_student: student.id }).then(({ data }) => { if (live && data) setBests(data); });
    return () => { live = false; };
  }, [student.id]);
  const starsFor = (g) => Array.from({ length: LEVELS }, (_, i) => bests[`${g}:${i + 1}`]?.stars || 0).reduce((a, b) => a + b, 0);
  const games = [
    { id: "memory", name: L.memory, how: L.memoryHow, color: "#2E8FD6" },
    { id: "pattern", name: L.pattern, how: L.patternHow, color: "#8E44AD" },
    { id: "sudoku", name: L.sudoku, how: L.sudokuHow, color: "#C0392B" },
    ...(band === "little" ? [] : [{ id: "target", name: L.target, how: band === "young" ? L.targetYoung : L.targetHow, color: "#E67E22" }]),
    { id: "sprint", name: L.sprint, how: L.sprintHow, color: GREEN }
  ];
  return (
    <section style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{L.games}</h2>
        <span style={small}>{L.fun}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginTop: 12 }}>
        {games.map((g) => (
          <button key={g.id} onClick={() => onPlay({ game: g.id })}
            style={{ textAlign: "left", fontFamily: "inherit", cursor: "pointer", border: "none", borderRadius: 16, padding: "14px 14px 12px", color: "#fff", background: g.color, minHeight: 112, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <strong style={{ fontSize: 17, lineHeight: 1.2 }}>{g.name}</strong>
            <span style={{ fontSize: 12, opacity: 0.92, marginTop: 6 }}>{g.how}</span>
            <span style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: 13, fontWeight: 600 }}>
              <Star size={15} fill="#FFE08A" color="#FFE08A" /> {starsFor(g.id)} / {LEVELS * 3}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- one game, with level picker and results
export function BrainGame({ student, game, fr, onClose }) {
  const L = fr ? T.fr : T.en;
  const band = bandOf(student.grade);
  const snd = useSound();
  const [bests, setBests] = useState({});
  const [level, setLevel] = useState(null);
  const [result, setResult] = useState(null);
  const [runKey, setRunKey] = useState(0);
  // Quieter in Copy the pattern, where the children listen to the notes.
  const hasMusic = band === "little" || band === "young";
  const music = useMusic(hasMusic, !!level && !result, game === "pattern" ? 0.4 : 1.3);
  const loadBests = () => supabase.rpc("bp_game_bests", { p_hub_student: student.id }).then(({ data }) => data && setBests(data));
  useEffect(() => { loadBests(); }, [student.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = { memory: L.memory, pattern: L.pattern, sudoku: L.sudoku, target: L.target, sprint: L.sprint }[game];
  const how = { memory: L.memoryHow, pattern: L.patternHow, sudoku: L.sudokuHow, target: band === "young" ? L.targetYoung : L.targetHow, sprint: L.sprintHow }[game];
  const unlocked = (lv) => lv === 1 || (bests[`${game}:${lv - 1}`]?.stars || 0) >= 1;

  const finish = async ({ score, stars, seconds }) => {
    if (stars >= 1) snd.win();
    let newBest = false;
    try {
      const { data } = await supabase.rpc("bp_game_save", { p_hub_student: student.id, p_game: game, p_level: level, p_score: score, p_stars: stars, p_seconds: seconds });
      newBest = !!data?.new_best && score > 0;
    } catch { /* score not saved; the game still ends */ }
    setResult({ score, stars, seconds, newBest });
    loadBests();
  };

  const header = (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
      <button style={{ ...ghostBtn, minHeight: 40, display: "inline-flex", alignItems: "center", gap: 6 }}
        onClick={() => (level && !result ? setLevel(null) : result ? (setResult(null), setLevel(null)) : onClose())}>
        <ArrowLeft size={18} /> {level && !result ? L.level + "s" : L.back}
      </button>
      <strong style={{ flex: 1, fontSize: 18 }}>{name}{level ? ` · ${L.level} ${level}` : ""}</strong>
      {hasMusic && (
        <button style={{ ...ghostBtn, minHeight: 40, padding: "0 12px", display: "inline-flex", alignItems: "center", gap: 6, opacity: music.on ? 1 : 0.65 }}
          onClick={music.toggle} aria-pressed={music.on}>
          <Music size={18} /> {L.music} {music.on ? L.on : L.off}
        </button>
      )}
      <button style={{ ...ghostBtn, minHeight: 40, padding: "0 10px" }} onClick={snd.toggle} aria-label={snd.muted ? "Sound on" : "Sound off"}>
        {snd.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
    </div>
  );

  if (result) {
    return (
      <div>
        {header}
        <section style={{ ...card, textAlign: "center", padding: "28px 18px" }}>
          <Trophy size={44} color={result.stars ? "#F2B705" : COLORS.muted} />
          <div style={{ margin: "10px 0 6px" }}><Stars n={result.stars} size={34} /></div>
          {result.stars === 0 && <div style={{ fontWeight: 600, marginBottom: 6 }}>{L.notYet}</div>}
          {result.newBest && <div style={{ ...pill("ok"), display: "inline-block", marginBottom: 8 }}>{L.newBest}</div>}
          <div style={{ fontSize: 30, fontWeight: 800 }}>{result.score}</div>
          <div style={small}>{L.score} · {L.time} {fmtTime(result.seconds)}</div>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginTop: 18 }}>
            <button style={ghostBtn} onClick={() => { setResult(null); setRunKey((k) => k + 1); }}><RotateCcw size={16} style={{ verticalAlign: -3 }} /> {L.again}</button>
            {level < LEVELS && result.stars >= 1 && <button style={primaryBtn} onClick={() => { setResult(null); setLevel(level + 1); setRunKey((k) => k + 1); }}>{L.next}</button>}
          </div>
        </section>
      </div>
    );
  }

  if (!level) {
    return (
      <div>
        {header}
        <section style={card}>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <p style={{ margin: 0, flex: 1, fontSize: 15 }}>{how}</p>
            {(band === "little" || band === "young") && (
              <button style={{ ...ghostBtn, minHeight: 36 }} onClick={() => speak(how, fr)}><Volume2 size={16} style={{ verticalAlign: -3 }} /> {L.listen}</button>
            )}
          </div>
        </section>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
          {Array.from({ length: LEVELS }, (_, i) => i + 1).map((lv) => {
            const b = bests[`${game}:${lv}`];
            const open = unlocked(lv);
            return (
              <button key={lv} disabled={!open} onClick={() => { setLevel(lv); setRunKey((k) => k + 1); }}
                style={{ ...cardToken, cursor: open ? "pointer" : "not-allowed", opacity: open ? 1 : 0.55, fontFamily: "inherit", textAlign: "center", padding: 14 }}>
                <div style={{ fontSize: 13, color: COLORS.muted }}>{L.level}</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>{open ? lv : <Lock size={24} />}</div>
                <Stars n={b?.stars || 0} size={18} />
                <div style={{ ...small, marginTop: 4 }}>{open ? (b ? `${L.best}: ${b.best}` : L.play) : L.locked}</div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const props = { key: runKey, band, level, fr, L, snd, onDone: finish };
  return (
    <div>
      {header}
      {game === "memory" && <Memory {...props} />}
      {game === "pattern" && <Pattern {...props} />}
      {game === "sudoku" && <Sudoku {...props} />}
      {game === "target" && <Target {...props} />}
      {game === "sprint" && <Sprint {...props} />}
    </div>
  );
}

// ================================================================ 1. Memory match
const PICS = [Sun, Moon, Fish, Dog, Cat, Heart, Leaf, Rabbit, Gift, Ship, Shell, Cherry, Bell, Cake, Bike, Apple, Car, Bird, Flower2, TreePine];
const PIC_COLORS = ["#E67E22", "#2E86C1", "#16A085", "#8E44AD", "#C0392B", "#D4AC0D", "#27AE60", "#AF601A"];

function Dots({ n, size = 10 }) {
  return (
    <span style={{ display: "inline-grid", gridTemplateColumns: `repeat(${n > 6 ? 5 : n > 3 ? 3 : n}, ${size}px)`, gap: Math.round(size * 0.45) }}>
      {Array.from({ length: n }, (_, i) => <span key={i} style={{ width: size, height: size, borderRadius: size / 2, background: "#2E86C1" }} />)}
    </span>
  );
}

// Pairs of different faces that mean the same thing. Values are unique so every card has one match.
function memoryPairs(band, level, n) {
  const pairs = [];
  const used = new Set();
  let guard = 0;
  const add = (key, a, b) => { if (used.has(key) || guard++ > 500) return; used.add(key); pairs.push([a, b]); };
  if (band === "little") {
    shuffle(PICS.map((P, i) => i)).slice(0, n).forEach((i) => {
      const face = { pic: i, color: PIC_COLORS[i % PIC_COLORS.length] };
      pairs.push([face, face]);
    });
    return pairs;
  }
  while (pairs.length < n && guard < 500) {
    if (band === "young") {
      if (level <= 3) { const k = rnd(1, 10); add(k, { dots: k }, { text: String(k) }); }
      else { const s = rnd(5, level >= 5 ? 20 : 12); const a = rnd(1, s - 1); add(s, { text: `${a} + ${s - a}` }, { text: String(s) }); }
    } else if (band === "middle") {
      if (level <= 3) { const a = rnd(2, level === 1 ? 5 : 9), b = rnd(2, 9); add(a * b, { text: `${a} × ${b}` }, { text: String(a * b) }); }
      else { const d = [2, 3, 4, 5, 6, 8, 10][rnd(0, 6)], nn = rnd(1, d - 1), k = rnd(2, 3); const g = gcd(nn, d); add(`${nn / g}/${d / g}`, { text: `${nn}/${d}` }, { text: `${nn * k}/${d * k}` }); }
    } else {
      if (level <= 3) {
        const opts = [[1, 2], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 10], [3, 10], [7, 10], [1, 8], [3, 8], [5, 8], [1, 20], [9, 20]];
        const [a, b] = opts[rnd(0, opts.length - 1)];
        const pct = (a / b) * 100;
        add(`${a}/${b}`, { text: `${a}/${b}` }, { text: level === 1 ? String(a / b) : `${pct}%` });
      } else {
        const x = rnd(-9, 12), a = rnd(2, 6), b = rnd(1, 15);
        add(x, { text: `${a}x + ${b} = ${a * x + b}` }, { text: `x = ${x}` });
      }
    }
  }
  return pairs;
}

function Face({ f }) {
  if (f.pic !== undefined) { const P = PICS[f.pic]; return <P size={34} color={f.color} strokeWidth={2.2} />; }
  if (f.dots) return <Dots n={f.dots} />;
  return <span style={{ fontSize: f.text.length > 9 ? 13 : f.text.length > 5 ? 16 : 22, fontWeight: 700, lineHeight: 1.15 }}>{f.text}</span>;
}

function Memory({ band, level, L, snd, onDone }) {
  const nPairs = band === "little" ? [3, 4, 5, 6, 6, 8][level - 1] : [4, 6, 6, 8, 10, 12][level - 1];
  const cards = useMemo(() => shuffle(memoryPairs(band, level, nPairs).flatMap(([a, b], i) => [{ id: `${i}a`, pair: i, face: a }, { id: `${i}b`, pair: i, face: b }])), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState([]);
  const [found, setFound] = useState(new Set());
  const [moves, setMoves] = useState(0);
  const [secs] = useTimer(found.size < nPairs);
  const busy = open.length === 2;
  const tap = (c) => {
    if (busy || found.has(c.pair) || open.some((o) => o.id === c.id)) return;
    const next = [...open, c];
    setOpen(next);
    snd.tone(520, 60);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      if (next[0].pair === next[1].pair) {
        snd.good();
        const f = new Set(found); f.add(c.pair);
        setTimeout(() => {
          setFound(f); setOpen([]);
          if (f.size === nPairs) {
            const m = moves + 1;
            const stars = m <= Math.ceil(nPairs * 1.6) ? 3 : m <= Math.ceil(nPairs * 2.4) ? 2 : 1;
            onDone({ score: Math.max(10, nPairs * 100 - (m - nPairs) * 15 - secs * 2), stars, seconds: secs });
          }
        }, 350);
      } else {
        snd.bad();
        setTimeout(() => setOpen([]), 900);
      }
    }
  };
  const cols = cards.length <= 6 ? 3 : cards.length <= 12 ? 4 : cards.length <= 16 ? 4 : 5;
  return (
    <>
      <div style={{ display: "flex", gap: 14, marginBottom: 10, ...small }}>
        <span>{L.moves}: <strong>{moves}</strong></span><span><Timer size={14} style={{ verticalAlign: -2 }} /> {fmtTime(secs)}</span>
        <span>{found.size} / {nPairs}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 8, maxWidth: 520, margin: "0 auto" }}>
        {cards.map((c) => {
          const up = found.has(c.pair) || open.some((o) => o.id === c.id);
          return (
            <button key={c.id} onClick={() => tap(c)} aria-label={up ? "card" : "hidden card"}
              style={{ aspectRatio: "1 / 1", borderRadius: 14, border: "none", cursor: "pointer", fontFamily: "inherit",
                background: found.has(c.pair) ? COLORS.okBg : up ? "#fff" : "linear-gradient(135deg, #2E86C1, #8E44AD)",
                boxShadow: up ? `inset 0 0 0 2px ${found.has(c.pair) ? GREEN : COLORS.line}` : "0 2px 6px rgba(0,0,0,.15)",
                transition: "transform .2s", transform: up ? "rotateY(0)" : "rotateY(10deg)", display: "flex", alignItems: "center", justifyContent: "center", padding: 4, color: COLORS.ink }}>
              {up ? <Face f={c.face} /> : <Star size={22} color="rgba(255,255,255,.6)" />}
            </button>
          );
        })}
      </div>
    </>
  );
}

// ================================================================ 2. Copy the pattern
const PADS = [
  { color: "#E74C3C", lit: "#FF8A7A", f: 330 }, { color: "#27AE60", lit: "#7DEB9F", f: 392 },
  { color: "#2E86C1", lit: "#86C5F0", f: 440 }, { color: "#F1C40F", lit: "#FFF08A", f: 523 },
  { color: "#8E44AD", lit: "#CFA0E8", f: 587 }, { color: "#E67E22", lit: "#FFC28A", f: 659 }
];

function Pattern({ band, level, L, snd, onDone }) {
  const nPads = level >= 4 && band !== "little" ? 6 : 4;
  const speed = [800, 700, 600, 650, 550, 450][level - 1] - (band === "upper" ? 50 : 0);
  const goal = { little: [3, 5, 7], young: [4, 6, 8], middle: [5, 8, 11], upper: [6, 9, 12] }[band];
  const [seq, setSeq] = useState([]);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState("ready"); // ready | show | input | over
  const [lit, setLit] = useState(-1);
  const started = useRef(Date.now());
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const play = (s) => {
    setPhase("show");
    s.forEach((p, i) => {
      timers.current.push(setTimeout(() => { setLit(p); snd.tone(PADS[p].f, speed * 0.6); }, 500 + i * speed));
      timers.current.push(setTimeout(() => setLit(-1), 500 + i * speed + speed * 0.6));
    });
    timers.current.push(setTimeout(() => { setPhase("input"); setStep(0); }, 500 + s.length * speed));
  };
  const nextRound = (s) => { const n = [...s, rnd(0, nPads - 1)]; setSeq(n); play(n); };
  const end = (done) => {
    setPhase("over");
    const stars = done >= goal[2] ? 3 : done >= goal[1] ? 2 : done >= goal[0] ? 1 : 0;
    timers.current.push(setTimeout(() => onDone({ score: done * 10 * level, stars, seconds: Math.round((Date.now() - started.current) / 1000) }), 1200));
  };
  const tap = (p) => {
    if (phase !== "input") return;
    setLit(p); setTimeout(() => setLit(-1), 180);
    if (p !== seq[step]) { snd.bad(); end(seq.length - 1); return; }
    snd.tone(PADS[p].f, 160);
    if (step + 1 === seq.length) {
      setPhase("show");
      timers.current.push(setTimeout(() => nextRound(seq), 700));
    } else setStep(step + 1);
  };
  const msg = phase === "ready" ? "" : phase === "show" ? L.watch : phase === "input" ? L.yourTurn : L.oops;
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <span style={small}>{L.round} <strong>{Math.max(1, seq.length)}</strong> · <Stars n={Math.max(0, seq.length - 1) >= goal[2] ? 3 : Math.max(0, seq.length - 1) >= goal[1] ? 2 : Math.max(0, seq.length - 1) >= goal[0] ? 1 : 0} size={16} /></span>
        <strong style={{ color: phase === "over" ? COLORS.bad : COLORS.ink }}>{msg}</strong>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${nPads === 6 ? 3 : 2}, 1fr)`, gap: 12, maxWidth: 380, margin: "0 auto" }}>
        {PADS.slice(0, nPads).map((p, i) => (
          <button key={i} onClick={() => tap(i)} aria-label={`pad ${i + 1}`}
            style={{ aspectRatio: "1 / 1", borderRadius: 22, border: "none", cursor: phase === "input" ? "pointer" : "default",
              background: lit === i ? p.lit : p.color, boxShadow: lit === i ? `0 0 26px ${p.lit}` : "0 3px 8px rgba(0,0,0,.18)",
              transform: lit === i ? "scale(1.05)" : "scale(1)", transition: "all .12s" }} />
        ))}
      </div>
      {phase === "ready" && <div style={{ textAlign: "center", marginTop: 16 }}><button style={primaryBtn} onClick={() => { started.current = Date.now(); nextRound([]); }}>{L.start}</button></div>}
    </>
  );
}

// ================================================================ 3a. Mini Sudoku
function makeSudoku(size) {
  const [br, bc] = size === 4 ? [2, 2] : [2, 3];
  const base = Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => ((r % br) * bc + Math.floor(r / br) + c) % size));
  const digits = shuffle(Array.from({ length: size }, (_, i) => i + 1));
  const bandsR = shuffle(Array.from({ length: size / br }, (_, i) => i));
  const rows = bandsR.flatMap((b) => shuffle(Array.from({ length: br }, (_, i) => b * br + i)));
  const stacks = shuffle(Array.from({ length: size / bc }, (_, i) => i));
  const cols = stacks.flatMap((s) => shuffle(Array.from({ length: bc }, (_, i) => s * bc + i)));
  return { br, bc, grid: rows.map((r) => cols.map((c) => digits[base[r][c]])) };
}
function sudokuOk(g, size, br, bc) {
  for (let i = 0; i < size; i++) {
    const row = new Set(g[i]), col = new Set(g.map((r) => r[i]));
    if (row.size !== size || col.size !== size || row.has(0) || col.has(0)) return false;
  }
  for (let r = 0; r < size; r += br) for (let c = 0; c < size; c += bc) {
    const s = new Set(); for (let i = 0; i < br; i++) for (let j = 0; j < bc; j++) s.add(g[r + i][c + j]);
    if (s.size !== size) return false;
  }
  return true;
}

function Sudoku({ band, level, L, snd, onDone }) {
  const size = band === "upper" || (band === "middle" && level >= 4) ? 6 : 4;
  const pics = band === "little";
  const holes = size === 4 ? [4, 5, 6, 8, 9, 10][level - 1] : [10, 12, 14, 16, 18, 20][level - 1];
  const { br, bc, grid: solved } = useMemo(() => makeSudoku(size), []); // eslint-disable-line react-hooks/exhaustive-deps
  const given = useMemo(() => { const g = solved.map((r) => [...r]); shuffle(Array.from({ length: size * size }, (_, i) => i)).slice(0, holes).forEach((i) => { g[Math.floor(i / size)][i % size] = 0; }); return g; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [g, setG] = useState(() => given.map((r) => [...r]));
  const [sel, setSel] = useState(null);
  const [mistakes, setMistakes] = useState(0);
  const [won, setWon] = useState(false);
  const [secs] = useTimer(!won);
  const clash = (r, c, v) => v && (g[r].some((x, j) => j !== c && x === v) || g.some((row, i) => i !== r && row[c] === v) ||
    Array.from({ length: br }, (_, i) => Math.floor(r / br) * br + i).some((rr) => Array.from({ length: bc }, (_, j) => Math.floor(c / bc) * bc + j).some((cc) => (rr !== r || cc !== c) && g[rr][cc] === v)));
  const put = (v) => {
    if (!sel || won) return;
    const [r, c] = sel; if (given[r][c]) return;
    const n = g.map((row) => [...row]); n[r][c] = v; setG(n);
    if (v && clash(r, c, v)) { setMistakes((m) => m + 1); snd.bad(); } else if (v) snd.tone(600, 70);
    if (sudokuOk(n, size, br, bc)) {
      setWon(true); snd.good();
      const par = size === 4 ? 40 + holes * 8 : 90 + holes * 12;
      const stars = mistakes === 0 && secs <= par ? 3 : mistakes <= 2 && secs <= par * 2 ? 2 : 1;
      setTimeout(() => onDone({ score: Math.max(10, holes * 50 - mistakes * 20 - secs), stars, seconds: secs }), 700);
    }
  };
  const PIC = [Sun, Heart, Fish, Leaf, Star, Moon];
  const show = (v) => { if (!v) return ""; if (!pics) return v; const P = PIC[v - 1]; return <P size={26} color={PIC_COLORS[v - 1]} strokeWidth={2.4} />; };
  const cell = size === 4 ? 66 : 50;
  return (
    <>
      <div style={{ display: "flex", gap: 14, marginBottom: 10, ...small }}>
        <span><Timer size={14} style={{ verticalAlign: -2 }} /> {fmtTime(secs)}</span>
        {mistakes > 0 && <span style={{ color: COLORS.bad }}>× {mistakes}</span>}
        {won && <strong style={{ color: GREEN }}>{L.solved}</strong>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${size}, ${cell}px)`, justifyContent: "center", gap: 0 }}>
        {g.map((row, r) => row.map((v, c) => {
          const isSel = sel && sel[0] === r && sel[1] === c;
          const bad = v && !given[r][c] && clash(r, c, v);
          return (
            <button key={`${r}-${c}`} onClick={() => setSel([r, c])}
              style={{ width: cell, height: cell, fontSize: 24, fontWeight: given[r][c] ? 800 : 600, fontFamily: "inherit", cursor: given[r][c] ? "default" : "pointer",
                color: bad ? COLORS.bad : given[r][c] ? COLORS.ink : "#2E86C1", background: isSel ? "#FFF3C4" : given[r][c] ? COLORS.surface2 : "#fff",
                border: `1px solid ${COLORS.line}`, borderRight: (c + 1) % bc === 0 && c < size - 1 ? "3px solid #555" : `1px solid ${COLORS.line}`,
                borderBottom: (r + 1) % br === 0 && r < size - 1 ? "3px solid #555" : `1px solid ${COLORS.line}`,
                display: "flex", alignItems: "center", justifyContent: "center" }}>
              {show(v)}
            </button>
          );
        }))}
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 14 }}>
        {Array.from({ length: size }, (_, i) => i + 1).map((v) => (
          <button key={v} onClick={() => put(v)} style={{ ...ghostBtn, width: 52, height: 52, fontSize: 22, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{show(v)}</button>
        ))}
        <button onClick={() => put(0)} style={{ ...ghostBtn, width: 52, height: 52 }} aria-label={L.clear}><Delete size={20} /></button>
      </div>
    </>
  );
}

// ================================================================ 3b. Make the target
// Young: tap two numbers that add up to the target. Middle/upper: build an expression with the numbers
// (each used at most once) and + − × ÷ (and brackets for upper) that equals the target.
function evalExpr(tokens) {
  let i = 0;
  const peek = () => tokens[i];
  const factor = () => {
    const t = tokens[i++];
    if (t === "(") { const v = expr(); if (tokens[i++] !== ")") throw new Error("bracket"); return v; }
    if (typeof t === "number") return t;
    throw new Error("bad");
  };
  const term = () => { let v = factor(); while (peek() === "×" || peek() === "÷") { const op = tokens[i++]; const r = factor(); if (op === "÷") { if (r === 0) throw new Error("zero"); v = v / r; } else v = v * r; } return v; };
  function expr() { let v = term(); while (peek() === "+" || peek() === "−") { const op = tokens[i++]; const r = term(); v = op === "+" ? v + r : v - r; } return v; }
  const v = expr(); if (i !== tokens.length) throw new Error("extra"); return v;
}
function makeTarget(band, level) {
  if (band === "young") {
    const target = level <= 2 ? 10 : level <= 4 ? rnd(11, 20) : rnd(20, 50);
    const a = rnd(1, target - 1);
    const others = new Set();
    while (others.size < 4) { const x = rnd(1, target - 1); if (x !== a && x !== target - a) others.add(x); }
    return { target, nums: shuffle([a, target - a, ...others]) };
  }
  for (let t = 0; t < 200; t++) {
    const k = band === "upper" ? 4 : level <= 3 ? 3 : 4;
    const nums = Array.from({ length: k }, () => rnd(1, band === "upper" ? 12 : level <= 2 ? 6 : 10));
    const ops = band === "upper" || level >= 3 ? ["+", "−", "×", "÷"] : ["+", "−"];
    const use = nums.slice(0, level <= 2 ? 2 : 3);
    const toks = [use[0]];
    for (let j = 1; j < use.length; j++) toks.push(ops[rnd(0, ops.length - 1)], use[j]);
    try {
      const v = evalExpr(toks);
      if (Number.isInteger(v) && v > 0 && v <= (band === "upper" ? 150 : 60) && !nums.includes(v)) return { target: v, nums: shuffle(nums) };
    } catch { /* try again */ }
  }
  return { target: 10, nums: [4, 6, 2, 3] };
}

function Target({ band, level, L, snd, onDone }) {
  const ROUNDS = 5;
  const [round, setRound] = useState(0);
  const [solvedN, setSolvedN] = useState(0);
  const [puzzle, setPuzzle] = useState(() => makeTarget(band, level));
  const [toks, setToks] = useState([]); // { n, i } for numbers, strings for ops
  const [msg, setMsg] = useState("");
  const [secs] = useTimer(round < ROUNDS);
  const used = new Set(toks.filter((t) => typeof t === "object").map((t) => t.i));
  const plain = toks.map((t) => (typeof t === "object" ? t.n : t));
  const ops = band === "young" ? [] : band === "upper" ? ["+", "−", "×", "÷", "(", ")"] : level >= 3 ? ["+", "−", "×", "÷"] : ["+", "−"];

  const advance = (ok) => {
    const s = solvedN + (ok ? 1 : 0);
    setSolvedN(s);
    if (round + 1 >= ROUNDS) {
      const stars = s >= 5 ? 3 : s >= 3 ? 2 : s >= 1 ? 1 : 0;
      setRound(ROUNDS);
      setTimeout(() => onDone({ score: s ? s * 100 + Math.max(0, 300 - secs) : 0, stars, seconds: secs }), 600);
    } else { setRound(round + 1); setPuzzle(makeTarget(band, level)); setToks([]); setMsg(""); }
  };
  const tapNum = (n, i) => {
    if (used.has(i)) return;
    const next = [...toks, { n, i }];
    setToks(next); snd.tone(500, 60);
    if (band === "young" && next.length === 2) {
      if (next[0].n + next[1].n === puzzle.target) { snd.good(); setMsg(L.solved); setTimeout(() => advance(true), 700); }
      else { snd.bad(); setMsg(L.notYet); setTimeout(() => { setToks([]); setMsg(""); }, 700); }
    }
  };
  const check = () => {
    try {
      const v = evalExpr(plain);
      if (Math.abs(v - puzzle.target) < 1e-9) { snd.good(); setMsg(L.solved); setTimeout(() => advance(true), 700); }
      else { snd.bad(); setMsg(`= ${Number.isInteger(v) ? v : v.toFixed(2)}. ${L.notYet}`); }
    } catch { snd.bad(); setMsg(L.notYet); }
  };
  if (round >= ROUNDS) return <section style={{ ...card, textAlign: "center" }}><strong>{L.solved}</strong></section>;
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", ...small, marginBottom: 8 }}>
        <span>{L.round} {round + 1} / {ROUNDS} · ✓ {solvedN}</span><span><Timer size={14} style={{ verticalAlign: -2 }} /> {fmtTime(secs)}</span>
      </div>
      <section style={{ ...card, textAlign: "center" }}>
        <div style={small}>{band === "young" ? L.targetYoung : L.targetHow}</div>
        <div style={{ fontSize: 46, fontWeight: 800, color: "#E67E22", margin: "6px 0" }}>{puzzle.target}</div>
        <div style={{ minHeight: 36, fontSize: 24, fontWeight: 700, letterSpacing: 1 }}>{plain.join(" ") || " "}</div>
        <div style={{ minHeight: 22, fontWeight: 600, color: msg === L.solved ? GREEN : COLORS.bad }}>{msg}</div>
      </section>
      <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
        {puzzle.nums.map((n, i) => (
          <button key={i} onClick={() => tapNum(n, i)} disabled={used.has(i)}
            style={{ width: 64, height: 64, borderRadius: 16, border: "none", fontSize: 26, fontWeight: 800, fontFamily: "inherit", cursor: "pointer",
              background: used.has(i) ? COLORS.neutralBg : "#E67E22", color: used.has(i) ? COLORS.muted : "#fff" }}>{n}</button>
        ))}
      </div>
      {ops.length > 0 && (
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 12 }}>
          {ops.map((o) => <button key={o} onClick={() => setToks([...toks, o])} style={{ ...ghostBtn, width: 52, height: 52, fontSize: 24, fontWeight: 700 }}>{o}</button>)}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 14 }}>
        {band !== "young" && <button style={primaryBtn} onClick={check} disabled={toks.length === 0}>{L.check}</button>}
        <button style={ghostBtn} onClick={() => { setToks(toks.slice(0, -1)); setMsg(""); }} disabled={!toks.length}><Delete size={16} style={{ verticalAlign: -3 }} /></button>
        <button style={ghostBtn} onClick={() => { setToks([]); setMsg(""); }}>{L.clear}</button>
        <button style={ghostBtn} onClick={() => advance(false)}>{L.skip}</button>
      </div>
    </>
  );
}

// ================================================================ 4. 60-second challenge
function sprintQuestion(band, level) {
  if (band === "little") {
    const n = rnd(1, level <= 2 ? 5 : 10);
    const opts = new Set([n]); while (opts.size < 3) { const x = rnd(1, level <= 2 ? 6 : 10); opts.add(x); }
    return { dots: n, answer: n, choices: shuffle([...opts]) };
  }
  if (band === "young") {
    const max = [10, 10, 20, 20, 50, 100][level - 1];
    if (level % 2 === 1 || Math.random() < 0.5) { const a = rnd(0, max), b = rnd(0, max - a); return { q: `${a} + ${b}`, answer: a + b }; }
    const a = rnd(1, max), b = rnd(0, a); return { q: `${a} − ${b}`, answer: a - b };
  }
  if (band === "middle") {
    const k = rnd(0, 9);
    if (level <= 2 || k < 5) { const a = rnd(2, level <= 1 ? 5 : 10), b = rnd(2, 10); return { q: `${a} × ${b}`, answer: a * b }; }
    if (level <= 4 || k < 8) { const b = rnd(2, 10), q = rnd(2, 10); return { q: `${b * q} ÷ ${b}`, answer: q }; }
    const a = rnd(11, 40), b = rnd(2, 9); return { q: `${a} × ${b}`, answer: a * b };
  }
  const k = rnd(0, level + 2);
  if (k <= 1) { const a = rnd(-15, 15), b = rnd(-15, 15); return { q: `${a} + (${b})`.replace(/-/g, "−"), answer: a + b }; }
  if (k <= 3) { const a = rnd(-12, 12), b = rnd(-9, 9); return { q: `${a} × (${b})`.replace(/-/g, "−"), answer: a * b }; }
  if (k <= 5) { const p = [10, 20, 25, 50, 75][rnd(0, 4)], n = [20, 40, 60, 80, 120, 200][rnd(0, 5)]; return { q: `${p}% of ${n}`, answer: (p * n) / 100 }; }
  const x = rnd(-6, 12), a = rnd(2, 7), b = rnd(1, 20); return { q: `${a}x + ${b} = ${a * x + b}, x = ?`, answer: x };
}

function Sprint({ band, level, L, snd, onDone }) {
  const goals = { little: [5, 9, 13], young: [10, 15, 20], middle: [10, 16, 22], upper: [8, 13, 18] }[band];
  const [started, setStarted] = useState(false);
  const [left, setLeft] = useState(60);
  const [q, setQ] = useState(() => sprintQuestion(band, level));
  const [val, setVal] = useState("");
  const [score, setScore] = useState(0);
  const [right, setRight] = useState(0);
  const [streak, setStreak] = useState(0);
  const [flash, setFlash] = useState(null);
  const finished = useRef(false);
  useEffect(() => {
    if (!started) return;
    const id = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [started]);
  useEffect(() => {
    if (started && left <= 0 && !finished.current) {
      finished.current = true;
      const stars = right >= goals[2] ? 3 : right >= goals[1] ? 2 : right >= goals[0] ? 1 : 0;
      onDone({ score, stars, seconds: 60 });
    }
  }, [left, started]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (ans) => {
    if (left <= 0) return;
    if (Number(ans) === q.answer) {
      const s = streak + 1;
      setStreak(s); setRight((r) => r + 1); setScore((x) => x + 10 + (s % 5 === 0 ? 20 : 0));
      snd.good(); setFlash("ok");
    } else { setStreak(0); snd.bad(); setFlash(`${q.answer}`); }
    setTimeout(() => setFlash(null), 450);
    setQ(sprintQuestion(band, level)); setVal("");
  };
  if (!started) return <div style={{ textAlign: "center", marginTop: 20 }}><button style={{ ...primaryBtn, fontSize: 20, padding: "14px 30px" }} onClick={() => setStarted(true)}>{L.start}</button></div>;
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", band === "upper" ? "−" : "", "0", "⌫"];
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <span style={{ fontSize: 22, fontWeight: 800, color: left <= 10 ? COLORS.bad : COLORS.ink }}><Timer size={20} style={{ verticalAlign: -3 }} /> {Math.max(0, left)}</span>
        <span style={small}>{L.score} <strong>{score}</strong> · {L.streak} <strong>{streak}</strong></span>
      </div>
      <div style={{ height: 8, background: COLORS.neutralBg, borderRadius: 4, overflow: "hidden", marginBottom: 12 }}>
        <div style={{ width: `${(Math.max(0, left) / 60) * 100}%`, height: "100%", background: left <= 10 ? COLORS.bad : GREEN, transition: "width 1s linear" }} />
      </div>
      <section style={{ ...card, textAlign: "center", background: flash === "ok" ? COLORS.okBg : flash ? COLORS.badBg : cardToken.background }}>
        {q.dots ? <div style={{ padding: 8 }}><Dots n={q.dots} size={26} /></div> : <div style={{ fontSize: 34, fontWeight: 800 }}>{q.q}</div>}
        <div style={{ fontSize: 28, minHeight: 38, fontWeight: 700, color: "#2E86C1" }}>{flash && flash !== "ok" ? <span style={{ color: COLORS.bad, fontSize: 18 }}>= {flash}</span> : val || " "}</div>
      </section>
      {q.choices ? (
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          {q.choices.map((c) => <button key={c} onClick={() => submit(c)} style={{ width: 76, height: 76, borderRadius: 18, border: "none", background: "#2E86C1", color: "#fff", fontSize: 32, fontWeight: 800, cursor: "pointer" }}>{c}</button>)}
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, maxWidth: 300, margin: "0 auto" }}>
          {keys.map((k, i) => k === "" ? <span key={i} /> : (
            <button key={i} onClick={() => setVal(k === "⌫" ? val.slice(0, -1) : k === "−" ? (val.startsWith("-") ? val.slice(1) : "-" + val) : (val + k).slice(0, 6))}
              style={{ ...ghostBtn, height: 56, fontSize: 24, fontWeight: 700 }}>{k}</button>
          ))}
          <button onClick={() => val !== "" && val !== "-" && submit(val)} style={{ ...primaryBtn, gridColumn: "1 / -1", height: 54, fontSize: 18 }}>{L.check}</button>
        </div>
      )}
    </>
  );
}

// ================================================================ staff: who played (Class progress)
export function ClassGames({ grade }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let live = true;
    supabase.rpc("bp_class_games", { p_grade: grade, p_days: 14 }).then(({ data }) => { if (live) setRows(data || []); });
    return () => { live = false; };
  }, [grade]);
  if (!rows) return null;
  const NAMES = { memory: "Memory", pattern: "Pattern", sudoku: "Sudoku", target: "Target", sprint: "60-second" };
  return (
    <section style={card}>
      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Brain games, last 14 days</h2>
      <p style={{ ...small, margin: "4px 0 10px" }}>Just for fun: games don't count toward milestones.</p>
      {rows.length === 0 ? <p style={{ ...small, margin: 0 }}>No one in this class has played yet.</p> : (
        <div style={{ display: "grid", gap: 6 }}>
          {rows.map((r) => (
            <div key={r.student} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", border: `1px solid ${COLORS.line}`, borderRadius: 10, padding: "8px 10px" }}>
              <strong style={{ flex: "1 1 160px" }}>{r.name}</strong>
              <span style={small}>{r.plays} games · {r.minutes} min</span>
              <span style={small}><Star size={13} fill="#F2B705" color="#F2B705" style={{ verticalAlign: -2 }} /> {r.stars}</span>
              <span style={small}>{(r.games || []).map((g) => NAMES[g] || g).join(", ")}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
