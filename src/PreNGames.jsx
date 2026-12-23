// BrightPath games for Pre-N, ages 2-3 (Myri, 23 Dec 2026; mockup "BrightPath Pre-N games mockup").
// Pop the bubbles · Who says moo? · Find the same · Feed the bunny · Peekaboo.
// For a child sitting with an adult: no timer, no levels, no scores, and nothing is saved.
// The words in the games are always in English (that is what the child learns); names and help follow the Hub language.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Music } from "lucide-react";
import "@fontsource/fredoka/latin-600.css";
import "@fontsource/fredoka/latin-700.css";
import { useMusic } from "./BrainGames";
import { COLORS, card as cardToken } from "./ui/tokens";

const FONT = "Fredoka, system-ui, sans-serif";
const W = 390, H = 844; // every game is drawn on this stage, then scaled to the screen
const INK = "#5C1220";

export const isPreN = (grade) => grade === "Pre-N";

const T = {
  en: {
    title: "Let's play!", lead: "Sit together, tap a picture and say the words.", foot: "Five minutes is plenty. No timer, no scores.",
    back: "Back to the games", hear: "Hear it again", music: "Music",
    bubbles: "Pop the bubbles", animals: "Who says moo?", match: "Find the same", bunny: "Feed the bunny", peekaboo: "Peekaboo"
  },
  fr: {
    title: "On joue !", lead: "Asseyez-vous avec votre enfant, touchez une image et répétez les mots en anglais.", foot: "Cinq minutes suffisent. Pas de chronomètre, pas de score.",
    back: "Retour aux jeux", hear: "Réécouter", music: "Musique",
    bubbles: "Éclate les bulles", animals: "Qui fait meuh ?", match: "Trouve le même", bunny: "Nourris le lapin", peekaboo: "Coucou !"
  }
};

function say(text) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = 0.8;
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
  } catch { /* no voice on this device */ }
}

// One timer at a time, always cleared when the game closes.
function useLater() {
  const t = useRef(null);
  useEffect(() => () => clearTimeout(t.current), []);
  return (fn, ms) => { clearTimeout(t.current); t.current = setTimeout(fn, ms); };
}

const plain = { padding: 0, border: 0, background: "none", cursor: "pointer", touchAction: "manipulation", WebkitTapHighlightColor: "transparent" };
const abs = (left, top, width, height) => ({ position: "absolute", left, top, width, height });
// ground: [height at the left edge, height at the right edge, color], so the ground also fills wide and tall screens.
const Backdrop = ({ ground, children }) => (
  <svg aria-hidden="true" width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
    {children}
    {ground.map(([l, r, fill]) => <path key={fill} d={`M-3000 ${l} H1 V${H - 1} H${W - 1} V${r} H3400 V3000 H-3000Z`} fill={fill} />)}
  </svg>
);
const Words = ({ style, children }) => (
  <div aria-live="polite" style={{ position: "absolute", left: 20, right: 20, height: 84, boxSizing: "border-box", padding: "0 14px", borderRadius: 28, background: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontSize: 30, lineHeight: 1.15, fontWeight: 700, color: INK, ...style }}>{children}</div>
);

// ---------------------------------------------------------------- pictures
const CowArt = () => (<>
  <path d="M52 44 Q30 34 36 12 Q54 18 68 36Z M168 44 Q190 34 184 12 Q166 18 152 36Z" fill="#E8C98A" />
  <ellipse cx="30" cy="74" rx="28" ry="16" fill="#4A3532" transform="rotate(-14 30 74)" /><ellipse cx="190" cy="74" rx="28" ry="16" fill="#4A3532" transform="rotate(14 190 74)" />
  <rect x="42" y="28" width="136" height="166" rx="66" fill="#FFFFFF" />
  <path d="M112 28 Q178 28 178 98 Q150 112 128 86 Q110 60 112 28Z" fill="#4A3532" />
  <circle cx="82" cy="90" r="10" fill="#241012" /><circle cx="140" cy="90" r="13" fill="#FFFFFF" /><circle cx="140" cy="90" r="9" fill="#241012" /><circle cx="85" cy="87" r="3" fill="#FFFFFF" /><circle cx="143" cy="87" r="3" fill="#FFFFFF" />
  <ellipse cx="110" cy="152" rx="66" ry="42" fill="#F6B7B4" /><ellipse cx="88" cy="144" rx="7" ry="9" fill="#B5605F" /><ellipse cx="132" cy="144" rx="7" ry="9" fill="#B5605F" />
  <path d="M88 170 Q110 184 132 170" fill="none" stroke="#B5605F" strokeWidth="5" strokeLinecap="round" />
</>);
const DuckArt = () => (<>
  <path d="M66 160 v12 h-14 M98 160 v12 h14" fill="none" stroke="#E8792B" strokeWidth="8" strokeLinecap="round" />
  <path d="M22 108 Q12 82 30 74 Q42 98 84 96 Q150 92 146 126 Q140 164 82 164 Q34 164 22 108Z" fill="#FFD23F" />
  <circle cx="112" cy="58" r="42" fill="#FFD23F" />
  <path d="M58 116 Q84 108 106 122 Q92 146 66 140Z" fill="#EDB41F" />
  <path d="M146 52 Q174 54 172 66 Q168 78 144 74Z" fill="#F28C38" />
  <circle cx="124" cy="48" r="8" fill="#241012" /><circle cx="127" cy="45" r="2.6" fill="#FFFFFF" />
</>);
const CatArt = () => (<>
  <path d="M26 76 L28 14 L74 42Z M148 76 L146 14 L100 42Z" fill="#E9873F" /><path d="M38 56 L39 32 L58 44Z M136 56 L135 32 L116 44Z" fill="#F9C9B0" />
  <ellipse cx="87" cy="98" rx="68" ry="62" fill="#F29A52" />
  <path d="M87 38 v24 M66 42 l5 18 M108 42 l-5 18" stroke="#CF6C26" strokeWidth="7" strokeLinecap="round" />
  <circle cx="62" cy="92" r="10" fill="#241012" /><circle cx="112" cy="92" r="10" fill="#241012" /><circle cx="65" cy="89" r="3" fill="#FFFFFF" /><circle cx="115" cy="89" r="3" fill="#FFFFFF" />
  <path d="M80 110 h14 l-7 8Z" fill="#B24A3A" /><path d="M87 118 q-10 14 -20 4 M87 118 q10 14 20 4" fill="none" stroke="#7A3520" strokeWidth="4" strokeLinecap="round" />
  <path d="M44 112 L10 106 M44 122 L12 128 M130 112 L164 106 M130 122 L162 128" stroke="#7A3520" strokeWidth="3" strokeLinecap="round" />
</>);
const BunnyHead = () => (<>
  <ellipse cx="96" cy="70" rx="26" ry="66" fill="#FFFFFF" transform="rotate(-8 96 70)" /><ellipse cx="96" cy="74" rx="12" ry="46" fill="#F7C3C6" transform="rotate(-8 96 74)" />
  <ellipse cx="174" cy="70" rx="26" ry="66" fill="#FFFFFF" transform="rotate(8 174 70)" /><ellipse cx="174" cy="74" rx="12" ry="46" fill="#F7C3C6" transform="rotate(8 174 74)" />
</>);
const BunnyFace = ({ open }) => (<>
  <ellipse cx="135" cy="176" rx="82" ry="70" fill="#FFFFFF" />
  <circle cx="104" cy="168" r="11" fill="#241012" /><circle cx="166" cy="168" r="11" fill="#241012" /><circle cx="108" cy="164" r="3.5" fill="#FFFFFF" /><circle cx="170" cy="164" r="3.5" fill="#FFFFFF" />
  <circle cx="82" cy="196" r="13" fill="#F7C3C6" /><circle cx="188" cy="196" r="13" fill="#F7C3C6" />
  <path d="M126 190 h18 l-9 10Z" fill="#D8747C" />
  <ellipse cx="135" cy="214" rx={open ? 16 : 10} ry={open ? 13 : 5} fill="#8C2F3B" />
</>);
const LionArt = () => (<>
  <circle cx="85" cy="82" r="76" fill="#B8641F" /><circle cx="85" cy="84" r="52" fill="#F7BE52" />
  <circle cx="66" cy="74" r="8" fill="#241012" /><circle cx="104" cy="74" r="8" fill="#241012" /><circle cx="69" cy="71" r="2.6" fill="#FFFFFF" /><circle cx="107" cy="71" r="2.6" fill="#FFFFFF" />
  <path d="M75 90 h20 l-10 11Z" fill="#7A3520" /><path d="M85 101 q-9 14 -20 5 M85 101 q9 14 20 5" fill="none" stroke="#7A3520" strokeWidth="5" strokeLinecap="round" />
</>);
const ElephantArt = () => (<>
  <ellipse cx="32" cy="76" rx="32" ry="44" fill="#8FA5B8" /><ellipse cx="138" cy="76" rx="32" ry="44" fill="#8FA5B8" /><ellipse cx="33" cy="78" rx="18" ry="28" fill="#F0BFC0" /><ellipse cx="137" cy="78" rx="18" ry="28" fill="#F0BFC0" />
  <ellipse cx="85" cy="76" rx="52" ry="56" fill="#A9BDCD" /><rect x="71" y="88" width="28" height="78" rx="14" fill="#A9BDCD" /><path d="M74 118 h22 M74 132 h22" stroke="#8FA5B8" strokeWidth="4" strokeLinecap="round" />
  <circle cx="64" cy="70" r="8" fill="#241012" /><circle cx="106" cy="70" r="8" fill="#241012" /><circle cx="67" cy="67" r="2.6" fill="#FFFFFF" /><circle cx="109" cy="67" r="2.6" fill="#FFFFFF" />
</>);
const MonkeyArt = () => (<>
  <circle cx="28" cy="78" r="26" fill="#7A4B2E" /><circle cx="162" cy="78" r="26" fill="#7A4B2E" /><circle cx="28" cy="78" r="14" fill="#EBC49A" /><circle cx="162" cy="78" r="14" fill="#EBC49A" />
  <ellipse cx="95" cy="80" rx="64" ry="66" fill="#7A4B2E" /><path d="M95 54 Q60 30 50 68 Q48 92 62 96 Q50 130 95 132 Q140 130 128 96 Q142 92 140 68 Q130 30 95 54Z" fill="#EBC49A" />
  <circle cx="74" cy="74" r="8" fill="#241012" /><circle cx="116" cy="74" r="8" fill="#241012" /><circle cx="77" cy="71" r="2.6" fill="#FFFFFF" /><circle cx="119" cy="71" r="2.6" fill="#FFFFFF" /><path d="M76 104 Q95 122 114 104" fill="none" stroke="#7A3520" strokeWidth="5" strokeLinecap="round" />
</>);
const BUSH = "M10 146 Q-6 96 36 86 Q36 36 84 46 Q120 14 146 60 Q190 70 176 146Z";
const SHAPES = {
  star: ["#E0A526", "M50 10 L62 37 L91 40 L69 60 L76 89 L50 74 L24 89 L31 60 L9 40 L38 37Z"],
  heart: ["#D33A45", "M50 86 C10 58 8 36 20 24 C32 13 46 20 50 32 C54 20 68 13 80 24 C92 36 90 58 50 86Z"],
  circle: ["#2A92D6", "M50 12 A38 38 0 1 1 49.9 12Z"],
  square: ["#3FA65A", "M16 16 H84 V84 H16Z"]
};
const Shape = ({ id, size }) => <svg aria-hidden="true" width={size} height={size} viewBox="0 0 100 100"><path d={SHAPES[id][1]} fill={SHAPES[id][0]} stroke={SHAPES[id][0]} strokeWidth="8" strokeLinejoin="round" /></svg>;

// ---------------------------------------------------------------- the five games
// Each one calls setHear(text) so the "Hear it again" button repeats what is on screen.
const BUBBLES = [
  ["Red", "#E5484D", "#C22F35", 28, 236, 138], ["Yellow", "#F7C531", "#8A6200", 218, 218, 126],
  ["Blue", "#2A92D6", "#1B6CA3", 96, 372, 140], ["Green", "#3FA65A", "#2B7A40", 266, 380, 108],
  ["Orange", "#F5893B", "#B4540F", 18, 512, 112], ["Purple", "#8E5BC4", "#6E3FA3", 226, 520, 136]];

function Bubbles({ setHear }) {
  const later = useLater();
  const [popped, setPopped] = useState([]);
  const [word, setWord] = useState(["Tap a bubble!", INK]);
  useEffect(() => { setHear(word[0]); }, [word]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { say("Tap a bubble!"); }, []);
  const pop = (i) => {
    if (popped.includes(i)) return;
    const [name, , ink] = BUBBLES[i];
    const next = [...popped, i];
    say(name); setPopped(next); setWord([`${name}!`, ink]);
    if (next.length === BUBBLES.length) later(() => { setPopped([]); setWord(["More bubbles!", INK]); say("More bubbles!"); }, 1500);
  };
  return (<>
    <Backdrop ground={[[690, 660, "#8CCB74"], [742, 742, "#6DB457"]]}>
      <circle cx="330" cy="150" r="42" fill="#FFD66B" />
      <g fill="#FFFFFF"><ellipse cx="80" cy="190" rx="58" ry="20" /><circle cx="62" cy="176" r="22" /><circle cx="96" cy="170" r="28" /></g>
      <path d="M0 690 Q110 630 220 680 T390 660 V844 H0Z" fill="#8CCB74" /><path d="M0 742 Q140 700 390 742 V844 H0Z" fill="#6DB457" />
    </Backdrop>
    {BUBBLES.map(([name, color, , x, y, s], i) => {
      const gone = popped.includes(i);
      return (
        <button key={name} className="pren-bob" aria-label={`${name} bubble`} disabled={gone} onClick={() => pop(i)}
          style={{ ...plain, ...abs(x, y, s, s), opacity: gone ? 0 : 1, scale: gone ? "1.5" : "1", transition: "opacity .25s, scale .25s", animationDuration: `${3 + i * 0.4}s` }}>
          <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill={color} /><circle cx="50" cy="50" r="46" fill="none" stroke="#FFFFFF" strokeWidth="4" opacity="0.75" /><path d="M22 44 A30 30 0 0 1 42 22" fill="none" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" opacity="0.9" /></svg>
        </button>
      );
    })}
    <Words style={{ bottom: 36, fontSize: 40, color: word[1] }}>{word[0]}</Words>
  </>);
}

const SOUNDS = { cow: "Moo", duck: "Quack", cat: "Meow" };
const NEXT_ANIMAL = { cow: "duck", duck: "cat", cat: "cow" };
const askAnimal = (id) => `Who says ${SOUNDS[id].toLowerCase()}?`;

function Animals({ setHear }) {
  const later = useLater();
  const [ask, setAsk] = useState("cow");
  const [big, setBig] = useState("");
  const [line, setLine] = useState(askAnimal("cow"));
  useEffect(() => { setHear(line); }, [line]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { say(askAnimal("cow")); }, []);
  const tap = (id) => {
    const right = id === ask;
    const text = right ? `${SOUNDS[id]}! Yes, the ${id}!` : `${SOUNDS[id]}! That is the ${id}.`;
    say(text); setLine(text); setBig(id);
    later(() => { const n = right ? NEXT_ANIMAL[id] : ask; setAsk(n); setBig(""); setLine(askAnimal(n)); say(askAnimal(n)); }, 3000);
  };
  const animal = (id, name, box, [w, h], Art) => (
    <button key={id} aria-label={name} onClick={() => tap(id)} style={{ ...plain, ...abs(...box), transition: "scale .25s", scale: big === id ? "1.14" : "1" }}>
      <svg aria-hidden="true" width={w} height={h} viewBox={`0 0 ${w} ${h}`}><Art /></svg>
    </button>
  );
  return (<>
    <Backdrop ground={[[300, 270, "#A9D67F"], [560, 560, "#86C063"]]}>
      <path d="M0 300 Q120 240 240 290 T390 270 V844 H0Z" fill="#A9D67F" /><path d="M0 560 Q200 510 390 560 V844 H0Z" fill="#86C063" />
      <path d="M262 262 V196 L312 158 L362 196 V262Z" fill="#B3323B" /><path d="M252 202 L312 154 L372 202" fill="none" stroke="#5C1220" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" /><rect x="294" y="216" width="36" height="46" fill="#FFF4DC" />
    </Backdrop>
    <Words style={{ right: "auto", top: 112, width: 214, height: 104 }}>{line}</Words>
    {animal("cow", "Cow", [85, 292, 220, 210], [220, 210], CowArt)}
    {animal("duck", "Duck", [14, 574, 178, 178], [178, 178], DuckArt)}
    {animal("cat", "Cat", [202, 578, 174, 174], [174, 174], CatArt)}
  </>);
}

const ROUNDS = [["star", ["heart", "star", "circle"]], ["circle", ["circle", "square", "star"]], ["heart", ["square", "star", "heart"]], ["square", ["heart", "square", "circle"]]];

function Match({ setHear }) {
  const later = useLater();
  const [round, setRound] = useState(0);
  const [big, setBig] = useState("");
  const [want, choices] = ROUNDS[round];
  const [line, setLine] = useState(`Find the ${want}`);
  useEffect(() => { setHear(line); }, [line]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { say("Find the star"); }, []);
  const tap = (id) => {
    const right = id === want;
    const text = right ? `Yes! A ${id}!` : `That is a ${id}`;
    say(text); setLine(text); setBig(id);
    later(() => { const r = right ? (round + 1) % ROUNDS.length : round; const q = `Find the ${ROUNDS[r][0]}`; setRound(r); setBig(""); setLine(q); say(q); }, 2200);
  };
  return (<>
    <Backdrop ground={[[520, 520, "#DDB970"], [540, 540, "#F3D9A4"]]}><path d="M0 520 H390 V844 H0Z" fill="#F3D9A4" /><path d="M0 520 H390 V540 H0Z" fill="#DDB970" /></Backdrop>
    <div role="img" aria-label={want} style={{ ...abs(65, 118, 260, 260), borderRadius: 48, background: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center" }}><Shape id={want} size={190} /></div>
    <Words style={{ top: 408, height: 76 }}>{line}</Words>
    <div style={{ position: "absolute", left: 14, right: 14, top: 600, display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
      {choices.map((id) => (
        <button key={id} aria-label={id} onClick={() => tap(id)}
          style={{ ...plain, height: 156, borderRadius: 32, background: "#FFFFFF", boxShadow: "0 8px 0 #DDB970", display: "flex", alignItems: "center", justifyContent: "center", transition: "scale .25s", scale: big === id ? "1.12" : "1" }}><Shape id={id} size={84} /></button>
      ))}
    </div>
  </>);
}

function Bunny({ setHear }) {
  const later = useLater();
  const [fed, setFed] = useState([]);
  const [line, setLine] = useState("Give me a carrot!");
  useEffect(() => { setHear(line); }, [line]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { say("Give me a carrot!"); }, []);
  const give = (i) => {
    if (fed.includes(i)) return;
    const next = [...fed, i];
    say(["One", "Two", "Three"][fed.length]); setFed(next); setLine(String(next.length));
    if (next.length === 3) later(() => {
      say("Three carrots! Thank you!"); setLine("Yum! Thank you!");
      later(() => { setFed([]); setLine("Give me a carrot!"); say("Give me a carrot!"); }, 3000);
    }, 1400);
  };
  return (<>
    <Backdrop ground={[[440, 440, "#77BC62"], [610, 610, "#8A5A3B"]]}>
      <path d="M0 440 Q195 390 390 440 V844 H0Z" fill="#77BC62" /><path d="M0 610 Q195 580 390 610 V844 H0Z" fill="#8A5A3B" />
      <path d="M0 690 Q195 660 390 690 M0 766 Q195 736 390 766" fill="none" stroke="#734728" strokeWidth="10" />
      <g fill="#FFFFFF"><circle cx="40" cy="470" r="7" /><circle cx="352" cy="488" r="7" /><circle cx="66" cy="540" r="7" /><circle cx="330" cy="560" r="7" /></g>
    </Backdrop>
    <Words style={{ top: 104, fontSize: line.length < 4 ? 56 : 30 }}>{line}</Words>
    <svg role="img" aria-label="A white bunny" width="270" height="380" viewBox="0 0 270 380" style={{ position: "absolute", left: 60, top: 204 }}>
      <BunnyHead />
      <ellipse cx="135" cy="296" rx="88" ry="80" fill="#FFFFFF" /><ellipse cx="135" cy="306" rx="52" ry="54" fill="#FBEFE6" />
      <ellipse cx="82" cy="364" rx="38" ry="16" fill="#FFFFFF" /><ellipse cx="188" cy="364" rx="38" ry="16" fill="#FFFFFF" />
      <BunnyFace open={fed.length > 0} />
    </svg>
    {[0, 1, 2].map((i) => {
      const gone = fed.includes(i);
      return (
        <button key={i} aria-label="Carrot" disabled={gone} onClick={() => give(i)}
          style={{ ...plain, ...abs(gone ? 145 : 25 + i * 120, gone ? 340 : 640, 100, 150), opacity: gone ? 0 : 1, scale: gone ? "0.3" : "1", transition: "left .5s, top .5s, scale .5s, opacity .3s .4s" }}>
          <svg aria-hidden="true" width="100" height="150" viewBox="0 0 100 150"><path d="M50 48 Q30 26 34 6 Q48 16 50 34 Q52 10 66 4 Q72 26 50 48Z" fill="#3E9449" /><path d="M22 58 Q50 34 78 58 Q78 104 50 146 Q22 104 22 58Z" fill="#F58A33" /><path d="M30 72 h18 M56 88 h14 M36 106 h12" stroke="#C9601A" strokeWidth="5" strokeLinecap="round" /></svg>
        </button>
      );
    })}
  </>);
}

function Peekaboo({ setHear }) {
  const later = useLater();
  const [up, setUp] = useState("");
  const line = up ? `Peekaboo! ${up}!` : "Who is hiding?";
  useEffect(() => { setHear(line); }, [line]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { say("Who is hiding?"); }, []);
  const tap = (who) => { say(`Peekaboo! ${who}!`); setUp(who); later(() => setUp(""), 2800); };
  const art = (who, left, shown, hidden, [w, h], Art) => (
    <svg aria-hidden="true" width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left, top: up === who ? shown : hidden, transition: "top .4s" }}><Art /></svg>
  );
  const bush = (label, who, box, fill, dots, dotFill) => (
    <button aria-label={label} onClick={() => tap(who)} style={{ ...plain, ...abs(...box) }}>
      <svg aria-hidden="true" width={box[2]} height={box[3]} viewBox="0 0 186 150" preserveAspectRatio="none"><path d={BUSH} fill={fill} /><g fill={dotFill}>{dots.map(([x, y]) => <circle key={x} cx={x} cy={y} r="9" />)}</g></svg>
    </button>
  );
  const D = [[56, 92], [108, 74], [138, 116], [88, 122]];
  return (<>
    <Backdrop ground={[[340, 310, "#E8B765"], [580, 590, "#D9A24C"]]}>
      <circle cx="70" cy="250" r="46" fill="#F58A4B" /><path d="M0 340 Q110 290 220 330 T390 310 V844 H0Z" fill="#E8B765" />
      <path transform="translate(0 34)" d="M318 330 Q324 270 312 232 M314 236 Q276 214 252 240 M314 236 Q350 206 384 234 M314 236 Q306 196 280 186 M314 236 Q330 196 356 188" fill="none" stroke="#4E8A3E" strokeWidth="12" strokeLinecap="round" />
      <path d="M0 580 Q195 540 390 590 V844 H0Z" fill="#D9A24C" />
    </Backdrop>
    <Words style={{ top: 104 }}>{line}</Words>
    {art("Elephant", 20, 286, 374, [170, 170], ElephantArt)}
    {art("Lion", 206, 290, 378, [170, 170], LionArt)}
    {bush("Left bush", "Elephant", [6, 400, 186, 150], "#4F9A48", D, "#7DBE6B")}
    {bush("Right bush", "Lion", [198, 400, 186, 150], "#3F8740", D, "#F4C542")}
    {art("Monkey", 100, 546, 628, [190, 170], MonkeyArt)}
    {bush("Front bush", "Monkey", [76, 640, 238, 180], "#5FAF55", D, "#D33A45")}
  </>);
}

const GAMES = {
  bubbles: { Game: Bubbles, bg: "#CDE9FA" }, animals: { Game: Animals, bg: "#FFE9B0" }, match: { Game: Match, bg: "#2A92D6" },
  bunny: { Game: Bunny, bg: "#BFE6C3" }, peekaboo: { Game: Peekaboo, bg: "#FFD9A0" }
};

// ---------------------------------------------------------------- full-screen stage
const fit = () => Math.min(window.innerWidth / W, window.innerHeight / H);

function Stage({ id, L, onClose }) {
  const { Game, bg } = GAMES[id];
  const [scale, setScale] = useState(fit);
  const [hear, setHear] = useState("");
  const music = useMusic(true, true, 0.35); // quiet: the children listen to the words
  useEffect(() => {
    const resize = () => setScale(fit());
    const key = (e) => { if (e.key === "Escape") onClose(); };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("resize", resize); window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("resize", resize); window.removeEventListener("keydown", key);
      try { window.speechSynthesis.cancel(); } catch { /* no voice */ }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const round = { ...plain, width: 52, height: 52, flex: "none", borderRadius: 26, display: "flex", alignItems: "center", justifyContent: "center" };
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={L[id]} style={{ position: "fixed", inset: 0, zIndex: 4000, background: bg, overflow: "hidden" }}>
      <style>{"@keyframes prenBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}.pren-bob{animation:prenBob 3s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.pren-bob{animation:none}}"}</style>
      <div style={{ position: "absolute", left: "50%", top: "50%", width: W, height: H, marginLeft: -W / 2, marginTop: -H / 2, transform: `scale(${scale})`, fontFamily: FONT, color: "#241012", userSelect: "none", WebkitUserSelect: "none" }}>
        <Game setHear={setHear} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, display: "flex", alignItems: "center", gap: 8, padding: "20px 14px" }}>
          <button aria-label={L.back} onClick={onClose} style={{ ...round, background: "#FFFFFF" }}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg></button>
          <strong style={{ flex: 1, fontSize: 24, lineHeight: 1.1, fontWeight: 600, textAlign: "center", color: id === "match" ? "#0B2238" : "#241012" }}>{L[id]}</strong>
          <button aria-label={L.music} aria-pressed={music.on} onClick={music.toggle} style={{ ...round, background: "#FFFFFF", position: "relative" }}>
            <Music size={26} color={INK} strokeWidth={2.6} opacity={music.on ? 1 : 0.45} />
            {!music.on && <span aria-hidden="true" style={{ position: "absolute", width: 34, height: 4, borderRadius: 2, background: INK, transform: "rotate(-45deg)" }} />}</button>
          <button aria-label={L.hear} onClick={() => say(hear)} style={{ ...round, background: INK }}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 9a4 4 0 0 1 0 6" /></svg></button>
        </div>
      </div>
    </div>, document.body);
}

// ---------------------------------------------------------------- the five pictures to choose from
const TILES = [
  ["bubbles", "#BFE3F8", "#0B2238", "0 0 358 150", <g key="g"><g stroke="#FFFFFF" strokeWidth="4"><circle cx="66" cy="66" r="40" fill="#E5484D" /><circle cx="158" cy="56" r="30" fill="#F7C531" /><circle cx="246" cy="76" r="48" fill="#2A92D6" /><circle cx="324" cy="42" r="24" fill="#3FA65A" /><circle cx="326" cy="114" r="26" fill="#8E5BC4" /></g><g fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round"><path d="M42 62 A26 26 0 0 1 60 42" /><path d="M140 54 A20 20 0 0 1 154 39" /><path d="M216 70 A32 32 0 0 1 238 46" /></g></g>],
  ["animals", "#A9D67F", "#173A10", "0 0 220 210", <CowArt key="c" />],
  ["match", "#FFE08A", "#4A3300", "0 8 150 118", <g key="m"><g strokeWidth="8" strokeLinejoin="round" fill="#C2410C" stroke="#C2410C"><path d="M44 18 L53 39 L76 41 L58 56 L64 79 L44 67 L24 79 L30 56 L12 41 L35 39Z" /><path d="M106 58 L115 79 L138 81 L120 96 L126 119 L106 107 L86 119 L92 96 L74 81 L97 79Z" /></g><circle cx="116" cy="32" r="18" fill="#2A92D6" /></g>],
  ["bunny", "#F6B58C", "#4A1D08", "20 0 230 250", <g key="b"><BunnyHead /><BunnyFace open /></g>],
  ["peekaboo", "#D9C2F0", "#34154F", "0 0 172 140", <g key="p"><svg width="116" height="116" x="28" y="0" viewBox="0 0 170 170"><LionArt /></svg><path d="M18 136 Q8 98 40 96 Q56 74 84 90 Q112 72 130 96 Q162 98 154 136Z" fill="#4F9A48" /></g>]
];

export function PreNGames({ fr }) {
  const L = fr ? T.fr : T.en;
  const [game, setGame] = useState(null);
  return (
    <section style={{ ...cardToken, marginBottom: 14, fontFamily: FONT }}>
      <h2 style={{ margin: 0, fontFamily: FONT, fontSize: 30, lineHeight: 1.1, fontWeight: 700, color: INK, textAlign: "center" }}>{L.title}</h2>
      <p style={{ margin: "6px 0 14px", fontFamily: "'Work Sans', system-ui, sans-serif", fontSize: 15, lineHeight: 1.4, textAlign: "center", color: COLORS.text2 }}>{L.lead}</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, maxWidth: 560, margin: "0 auto" }}>
        {TILES.map(([id, bg, ink, box, art], i) => (
          <button key={id} onClick={() => setGame(id)}
            style={{ ...plain, gridColumn: i === 0 ? "span 2" : undefined, borderRadius: 28, background: bg, color: ink, fontFamily: FONT, padding: "14px 10px 14px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 170 }}>
            <svg aria-hidden="true" viewBox={box} style={{ width: "100%", height: 118 }}>{art}</svg>
            <strong style={{ fontSize: i === 0 ? 24 : 20, lineHeight: 1.1, fontWeight: 700 }}>{L[id]}</strong>
          </button>
        ))}
      </div>
      <p style={{ margin: "14px 0 0", fontFamily: "'Work Sans', system-ui, sans-serif", fontSize: 14, lineHeight: 1.4, textAlign: "center", color: COLORS.text2 }}>{L.foot}</p>
      {game && <Stage key={game} id={game} L={L} onClose={() => setGame(null)} />}
    </section>
  );
}
