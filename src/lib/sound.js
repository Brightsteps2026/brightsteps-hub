// Sound that works on every phone and tablet (Myri, 23 Dec 2026: "the sound doesn't work").
// - iPhone and iPad: the ring/silent switch mutes games unless the page says it is playing media.
// - A phone only lets sound start from a tap, so sound that is still waiting is started again at the next tap.
// - Chrome loses a sentence spoken straight after another was stopped, so there is a short pause between them.

let users = 0;
// Call when sound starts; call the returned function when it ends (the microphone needs the normal mode back).
export function playbackMode() {
  const set = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* older phone */ } };
  users += 1; set("playback");
  let done = false;
  return () => { if (done) return; done = true; users -= 1; if (users <= 0) { users = 0; set("auto"); } };
}

const TAPS = ["pointerup", "touchend", "click", "keydown"];
export function wakeOnTap(ctx) {
  const wake = () => { if (ctx.state !== "running" && ctx.state !== "closed" && !document.hidden) ctx.resume().catch(() => {}); };
  wake();
  TAPS.forEach((t) => document.addEventListener(t, wake, true));
  return () => TAPS.forEach((t) => document.removeEventListener(t, wake, true));
}

let current = null; // kept here: Chrome drops a sentence nobody holds on to
let waiting = null;
let startedAt = 0;

export function pickVoice(lang = "en-US") {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const same = voices.filter((v) => v.lang?.replace("_", "-").toLowerCase() === lang.toLowerCase());
  const near = voices.filter((v) => v.lang?.toLowerCase().startsWith(lang.slice(0, 2)));
  return same.find((v) => /Google|Samantha|Natural|Amelie|Thomas/i.test(v.name)) || same[0] || near[0] || null;
}

export function sayAloud(text, { lang = "en-US", rate = 0.85 } = {}) {
  try {
    const s = window.speechSynthesis;
    if (!s || !text) return false;
    const go = () => {
      waiting = null;
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice(lang);
      if (v) u.voice = v;
      u.lang = v?.lang || lang; u.rate = rate; u.volume = 1;
      const end = () => { if (current === u) { current = null; startedAt = 0; } };
      u.onend = end; u.onerror = end;
      current = u; startedAt = Date.now();
      s.resume(); // a paused reader stays silent for ever
      s.speak(u);
    };
    clearTimeout(waiting);
    if (s.speaking || s.pending) { s.cancel(); waiting = setTimeout(go, 80); } else go();
    return true;
  } catch { return false; }
}
export function stopSaying() {
  clearTimeout(waiting); waiting = null; current = null; startedAt = 0;
  try { window.speechSynthesis?.cancel(); } catch { /* no voice */ }
}
// True while a sentence is being read. Some phones never report the end, so after 6 seconds we stop believing them.
export const isSaying = () => Date.now() < heldUntil || (!!current && Date.now() - startedAt < 6000);
// For recorded words: keeps the music soft for this long.
let heldUntil = 0;
export function holdSaying(ms) { heldUntil = ms ? Date.now() + ms : 0; }
