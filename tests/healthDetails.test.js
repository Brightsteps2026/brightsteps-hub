import { describe, it, expect } from "vitest";
import { readyToSend } from "../src/HealthDetails";
const ok = { aChoice: "none", allergies: "", cChoice: "yes", conditions: "Asthma", name: "Awa K", relationship: "", phone: "+225 07 00 00 00 00" };
describe("health details form", () => {
  it("needs an answer to every question", () => {
    expect(readyToSend(ok)).toBe(true);
    expect(readyToSend({ ...ok, aChoice: "" })).toBe(false);
    expect(readyToSend({ ...ok, conditions: " " })).toBe(false);
    expect(readyToSend({ ...ok, phone: "0700" })).toBe(false);
  });
});
