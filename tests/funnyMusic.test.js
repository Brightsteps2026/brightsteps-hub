import { describe, it, expect } from "vitest";
import { TUNES, notesOf, freqOf } from "../src/lib/funnyMusic";
describe("game music", () => {
  it("every bar is full and every note exists", () => {
    TUNES.forEach((t) => {
      expect(t.chords.length).toBe(t.melody.length);
      t.melody.forEach((bar) => {
        const notes = notesOf(bar);
        expect(notes.reduce((n, x) => n + x.length, 0)).toBe(8);
        notes.filter((x) => x.note !== "-").forEach((x) => expect(freqOf(x.note)).toBeGreaterThan(100));
      });
    });
    expect(Math.round(freqOf("A4"))).toBe(440);
  });
});
