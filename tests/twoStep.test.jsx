// Two-step sign-in: the code is asked before anything else, wrong codes stay out, others are not affected.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const st = vi.hoisted(() => ({ next: "aal2", current: "aal1", profileReads: 0 }));
vi.mock("../src/lib/supabaseClient", () => {
  const session = { access_token: "t", user: { id: "u1" } };
  const query = (table) => { const q = { select: () => q, eq: () => q, maybeSingle: () => Promise.resolve({ data: null }), single: () => { if (table === "profiles") st.profileReads++; return Promise.resolve({ data: { id: "u1", role: "admin", password_changed: true }, error: null }); } }; return q; };
  return { supabase: { from: query, auth: {
    getSession: () => Promise.resolve({ data: { session } }), getUser: () => Promise.resolve({ data: {}, error: null }), signOut: () => Promise.resolve({}),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    mfa: {
      getAuthenticatorAssuranceLevel: () => Promise.resolve({ data: { currentLevel: st.current, nextLevel: st.next }, error: null }),
      listFactors: () => Promise.resolve({ data: { totp: [{ id: "f1" }, { id: "f2" }], all: [] }, error: null }),
      challengeAndVerify: ({ factorId, code }) => { if (factorId === "f2" && code === "123456") { st.current = "aal2"; return Promise.resolve({ error: null }); } return Promise.resolve({ error: { code: "mfa_verification_failed", message: "Invalid TOTP code entered" } }); }
    } } } };
});
const { default: LoginGate } = await vi.importActual("../src/LoginGate");
let root, host;
const open = async () => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); await act(async () => { root.render(<LoginGate><p>INSIDE THE HUB</p></LoginGate>); }); await act(async () => { await new Promise((r) => setTimeout(r, 20)); }); };
const type = async (v) => { const i = host.querySelector("#two-step-code"); await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); }); await act(async () => { host.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 20)); }); };
afterEach(() => { act(() => root.unmount()); host.remove(); st.next = "aal2"; st.current = "aal1"; st.profileReads = 0; });
describe("two-step sign-in", () => {
  it("asks for the code first, refuses a wrong one, accepts the second device's code", async () => {
    await open();
    expect(host.textContent).toContain("Two-step sign-in");
    expect(st.profileReads).toBe(0);
    await type("000000");
    expect(host.textContent).toContain("not right");
    expect(host.textContent).not.toContain("INSIDE");
    await type("123 456");
    expect(host.textContent).toContain("INSIDE THE HUB");
  });
  it("does not ask people who have not turned it on", async () => {
    st.next = "aal1";
    await open();
    expect(host.textContent).toContain("INSIDE THE HUB");
  });
});
