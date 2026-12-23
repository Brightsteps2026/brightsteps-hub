// Pre-N (Myri, 23 Dec 2026): only the five games, each opens and plays; other grades keep their path.
import { describe, it, expect, afterEach, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { PreNGames } from "../src/PreNGames";
import { ChildHome } from "../src/BrightPath";
import { VOICE_FILES } from "../src/lib/preNVoice";
import { existsSync } from "node:fs";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../src/lib/funnyMusic", () => ({ startMusic: () => ({ stop() {} }) }));
let root, host;
const show = async (el) => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); await act(async () => root.render(el)); };
const btn = (text) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") || b.textContent) === text);
const tap = (text) => act(async () => btn(text).click());
const stage = () => document.querySelector("[role=dialog]");
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

describe("Pre-N games", () => {
  it("shows the five games and no Brain games to a Pre-N child", async () => {
    await show(<ChildHome student={{ id: "s2", grade: "Pre-N" }} audience="parent" fr={false} onPractise={() => {}} />);
    for (const g of ["Pop the bubbles", "Who says moo?", "Find the same", "Feed the bunny", "Peekaboo"]) expect(btn(g)).toBeTruthy();
    expect(host.textContent).not.toMatch(/Sudoku|60-second/);
  });
  it("shows French names to French-speaking parents", async () => {
    await show(<PreNGames fr />);
    expect(btn("Éclate les bulles")).toBeTruthy();
  });
  it("has a recording for every word", () => {
    VOICE_FILES.forEach((f) => expect(existsSync(`public/voice/pren/${f}.mp3`), f).toBe(true));
  });
  it("plays every game", async () => {
    vi.useFakeTimers();
    await show(<PreNGames fr={false} />);
    const wait = (ms) => act(async () => { vi.advanceTimersByTime(ms); });
    await tap("Pop the bubbles");
    for (const c of ["Red", "Yellow", "Blue", "Green", "Orange", "Purple"]) await tap(`${c} bubble`);
    await wait(1600); expect(stage().textContent).toContain("More bubbles!"); expect(btn("Red bubble").disabled).toBe(false);
    await tap("Back to the games"); expect(stage()).toBeNull();
    await tap("Who says moo?");
    await tap("Cat"); expect(stage().textContent).toContain("That is the cat"); await wait(3100); expect(stage().textContent).toContain("Who says moo?");
    await tap("Cow"); await wait(3100); expect(stage().textContent).toContain("Who says quack?");
    await tap("Back to the games"); await tap("Find the same");
    await tap("star"); await wait(2300); expect(stage().textContent).toContain("Find the circle");
    await tap("Back to the games"); await tap("Feed the bunny");
    for (let i = 0; i < 3; i++) await act(async () => [...document.querySelectorAll("[aria-label=Carrot]")][i].click());
    expect(stage().textContent).toContain("3"); await wait(1500); expect(stage().textContent).toContain("Yum!"); await wait(4100); expect(stage().textContent).toContain("Give me a carrot!");
    await tap("Back to the games"); await tap("Peekaboo");
    await tap("Right bush"); expect(stage().textContent).toContain("Lion!"); await wait(2900); expect(stage().textContent).toContain("Who is hiding?");
  });
});
