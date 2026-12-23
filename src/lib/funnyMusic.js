// Funny background music for the youngest children's games (Myri, 22 Dec 2026): Pre-N to Grade 2.
// Three short original tunes, played by the browser itself (no sound files to download).
// Each bar has 8 half-beats. Melody: "note:length", "-" is a rest, "~" slides up into the note.

import { playbackMode, wakeOnTap, isSaying } from "./sound";

export const TUNES = [
  { name: "Wobbly penguin", bpm: 126, chords: ["C", "C", "F", "G", "C", "F", "G", "C"], melody: [
    "E5:1 -:1 G5:1 -:1 E5:1 D5:1 C5:2", "E5:1 -:1 G5:1 -:1 ~A5:2 G5:2", "F5:1 -:1 A5:1 -:1 F5:1 E5:1 D5:2", "G5:1 F5:1 E5:1 D5:1 B4:2 -:2",
    "E5:1 -:1 G5:1 -:1 E5:1 D5:1 C5:2", "A5:1 A5:1 -:1 A5:1 ~C6:2 A5:2", "G5:1 -:1 F5:1 -:1 E5:1 -:1 D5:1 -:1", "C5:1 -:1 G4:1 -:1 C5:2 -:2"] },
  { name: "Bouncing jelly", bpm: 138, chords: ["F", "Bb", "F", "C", "F", "Bb", "C", "F"], melody: [
    "C5:1 F5:1 -:1 F5:1 A5:1 F5:1 C5:2", "D5:1 F5:1 -:1 F5:1 ~Bb5:2 F5:2", "A5:1 -:1 A5:1 G5:1 F5:1 -:1 C5:2", "E5:1 G5:1 E5:1 C5:1 -:4",
    "C5:1 F5:1 -:1 F5:1 A5:1 F5:1 C5:2", "D5:1 D5:1 F5:1 F5:1 ~Bb5:2 -:2", "G5:1 -:1 E5:1 -:1 C5:1 D5:1 E5:2", "F5:1 -:1 C5:1 -:1 F5:2 -:2"] },
  { name: "Tiptoe mouse", bpm: 108, chords: ["Am", "Am", "Dm", "E", "Am", "Dm", "E", "Am"], melody: [
    "A4:1 -:1 C5:1 -:1 E5:1 -:1 C5:1 -:1", "A4:1 -:1 C5:1 -:1 ~E5:2 -:2", "D5:1 -:1 F5:1 -:1 A5:1 -:1 F5:1 -:1", "E5:1 D#5:1 E5:1 D#5:1 E5:2 -:2",
    "A5:1 -:1 E5:1 -:1 C5:1 -:1 E5:1 -:1", "F5:1 -:1 D5:1 -:1 ~A5:2 -:2", "G#5:1 -:1 E5:1 -:1 B4:1 C5:1 D5:1 -:1", "C5:1 -:1 E5:1 -:1 A4:2 -:2"] }
];

const CHORDS = { C: ["C3", "E4", "G4"], F: ["F2", "F4", "A4"], G: ["G2", "D4", "G4"], Bb: ["Bb2", "D4", "F4"], Am: ["A2", "E4", "A4"], Dm: ["D3", "F4", "A4"], E: ["E2", "E4", "G#4"] };
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function freqOf(n) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(n);
  if (!m) throw new Error(`Unknown note ${n}`);
  return 440 * 2 ** ((STEP[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12 - 69) / 12);
}
export function notesOf(bar) {
  let at = 0;
  return bar.split(" ").map((x) => {
    const [n, len] = x.split(":"), length = Number(len), start = at;
    at += length;
    return { note: n.replace("~", ""), slide: n[0] === "~", start, length };
  });
}
export const loopSeconds = (tune) => (tune.melody.length * 4 * 60) / tune.bpm;

function pluck(ctx, out, type, freq, at, dur, vol, from) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from || freq, at);
  if (from) o.frequency.exponentialRampToValueAtTime(freq, at + Math.min(0.14, dur / 2));
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g); g.connect(out);
  o.start(at); o.stop(at + dur + 0.02);
}
// The "boing" at the end of each half of the tune.
function boing(ctx, out, at) {
  const o = ctx.createOscillator(), g = ctx.createGain(), w = ctx.createOscillator(), wg = ctx.createGain();
  o.type = "triangle"; o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(420, at + 0.38);
  w.frequency.value = 17; wg.gain.value = 45; w.connect(wg); wg.connect(o.frequency);
  g.gain.setValueAtTime(0.16, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
  o.connect(g); g.connect(out); o.start(at); w.start(at); o.stop(at + 0.45); w.stop(at + 0.45);
}

export function scheduleBar(ctx, out, tune, bar, at) {
  const half = 30 / tune.bpm;
  notesOf(tune.melody[bar]).forEach((n) => {
    if (n.note === "-") return;
    const f = freqOf(n.note), t = at + n.start * half, d = n.length * half * 0.95;
    pluck(ctx, out, "triangle", f, t, Math.max(0.16, d), 0.2, n.slide ? f / 1.6 : 0);
    pluck(ctx, out, "square", f * 2, t, 0.07, 0.018);
  });
  const [bass, a, b] = CHORDS[tune.chords[bar]].map(freqOf);
  [0, 4].forEach((s) => pluck(ctx, out, "triangle", s ? bass * 1.5 : bass, at + s * half, half * 1.6, 0.24));
  [2, 6].forEach((s) => { pluck(ctx, out, "triangle", a, at + s * half, 0.12, 0.07); pluck(ctx, out, "triangle", b, at + s * half, 0.12, 0.07); });
  if (bar === 3 || bar === 7) boing(ctx, out, at + 6 * half);
}

// Plays the tunes one after another until stop() is called.
export function startMusic(volume = 1) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return { stop() {} };
  const endPlayback = playbackMode();
  const ctx = new Ctx(), out = ctx.createGain();
  out.gain.value = volume; out.connect(ctx.destination);
  const stopWaking = wakeOnTap(ctx);
  let tune = Math.floor(Math.random() * TUNES.length), bar = 0, round = 0, next = ctx.currentTime + 0.1;
  const tick = () => {
    if (ctx.state !== "running") return; // waiting for a tap: see wakeOnTap
    // Softer while the Hub is reading something aloud.
    out.gain.setTargetAtTime(isSaying() ? volume * 0.4 : volume, ctx.currentTime, 0.1);
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.4) {
      scheduleBar(ctx, out, TUNES[tune], bar, next);
      next += 240 / TUNES[tune].bpm;
      bar += 1;
      if (bar === TUNES[tune].melody.length) { bar = 0; round += 1; if (round === 2) { round = 0; tune = (tune + 1) % TUNES.length; } }
    }
  };
  const id = setInterval(() => { if (!document.hidden) tick(); }, 120);
  const onHide = () => (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  document.addEventListener("visibilitychange", onHide);
  tick();
  return { stop() { clearInterval(id); stopWaking(); endPlayback(); document.removeEventListener("visibilitychange", onHide); ctx.close().catch(() => {}); } };
}
