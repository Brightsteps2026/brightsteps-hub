// The recorded voice of the Pre-N games (Myri, 23 Dec 2026): the same warm voice on every phone, not the device's own.
// One small sound file per sentence, in public/voice/pren. Made with Kokoro (Apache 2.0, voice "af_heart").
// A sentence with no recording is read by the device's voice instead.
import { playbackMode, wakeOnTap, sayAloud, stopSaying, holdSaying } from "./sound";

const PHRASES = ["Red!", "Yellow!", "Blue!", "Green!", "Orange!", "Purple!", "One!", "Two!", "Three!",
  "Tap a bubble!", "More bubbles!", "Give me a carrot!", "One, two, three carrots! Thank you!", "Yum! Thank you!", "Who is hiding?",
  ...[["cow", "Moo"], ["duck", "Quack"], ["cat", "Meow"]].flatMap(([a, s]) => [`Who says ${s}?`, `${s}! Yes, the ${a}!`, `${s}! That is the ${a}.`]),
  ...["star", "circle", "heart", "square"].flatMap((x) => [`Find the ${x}`, `Yes! A ${x}!`, `That is a ${x}`]),
  ...["Elephant", "Lion", "Monkey"].map((x) => `Peekaboo! ${x}!`)];
const NUMBERS = { 1: "one", 2: "two", 3: "three" };
export const slugOf = (text) => NUMBERS[text] || String(text).toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
export const VOICE_FILES = PHRASES.map(slugOf);
const KNOWN = new Set(VOICE_FILES);

const files = new Map(); // slug -> promise of the file's bytes
const load = (slug) => {
  if (!files.has(slug)) files.set(slug, fetch(`/voice/pren/${slug}.mp3`).then((r) => {
    if (!r.ok) throw new Error(`No recording: ${slug}`);
    return r.arrayBuffer();
  }).catch((e) => { files.delete(slug); throw e; }));
  return files.get(slug);
};
// Called when the pictures are shown, so the words are ready before the first tap.
export const loadPreNVoice = () => VOICE_FILES.forEach((s) => load(s).catch(() => {}));

let ctx = null, close = [], playing = null, turn = 0;
const buffers = new Map();

// Opens the sound inside the tap that opens the game (phones ask for that).
export function openVoice() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (ctx || !Ctx) return;
  const end = playbackMode();
  ctx = new Ctx();
  close = [end, wakeOnTap(ctx)];
}
export function closeVoice() {
  turn += 1; playing = null; buffers.clear(); holdSaying(0); stopSaying();
  close.forEach((f) => f()); close = [];
  ctx?.close().catch(() => {}); ctx = null;
}

export async function sayPreN(text) {
  const slug = slugOf(text), mine = ++turn, c = ctx; // the newest word wins
  try { playing?.stop(); } catch { /* already ended */ }
  playing = null;
  const device = () => { if (mine === turn) sayAloud(text, { rate: 0.8 }); };
  if (!c || !KNOWN.has(slug)) return device();
  try {
    if (!buffers.has(slug)) buffers.set(slug, await c.decodeAudioData((await load(slug)).slice(0)));
    if (mine !== turn || c !== ctx) return;
    stopSaying();
    const src = c.createBufferSource(), gain = c.createGain(), buffer = buffers.get(slug);
    src.buffer = buffer; gain.gain.value = 1.4;
    src.connect(gain); gain.connect(c.destination); src.start();
    playing = src;
    holdSaying(buffer.duration * 1000); // the music goes softer meanwhile
  } catch { device(); }
}
