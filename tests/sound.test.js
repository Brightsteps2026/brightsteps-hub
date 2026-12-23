import { describe, it, expect, vi, afterEach } from "vitest";
import { sayAloud, isSaying, playbackMode, stopSaying } from "../src/lib/sound";
afterEach(() => { stopSaying(); vi.useRealTimers(); delete window.speechSynthesis; delete navigator.audioSession; });
describe("sound", () => {
  it("pauses between two sentences, and stops waiting for a reader that never ends", () => {
    vi.useFakeTimers();
    globalThis.SpeechSynthesisUtterance = function (t) { this.text = t; };
    const said = [];
    window.speechSynthesis = { speaking: false, pending: false, getVoices: () => [], resume() {}, cancel() { this.speaking = false; }, speak(u) { said.push(u.text); this.speaking = true; } };
    sayAloud("Red"); expect(said).toEqual(["Red"]);
    sayAloud("Blue"); expect(said).toEqual(["Red"]);
    vi.advanceTimersByTime(100); expect(said).toEqual(["Red", "Blue"]);
    expect(isSaying()).toBe(true); vi.advanceTimersByTime(6500); expect(isSaying()).toBe(false);
  });
  it("gives the microphone its normal mode back when the last sound ends", () => {
    navigator.audioSession = { type: "auto" };
    const a = playbackMode(), b = playbackMode();
    expect(navigator.audioSession.type).toBe("playback"); a(); a(); expect(navigator.audioSession.type).toBe("playback"); b(); expect(navigator.audioSession.type).toBe("auto");
  });
});
