// Look-only accounts get no Print or Download buttons (Myri, 27 Dec 2026); everyone else keeps them.
import { describe, it, expect, afterEach } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { emptyData } from "../src/data/constants";
import { setCopyBlocked, copyBlocked } from "../src/lib/copyGuard";
import { StudentsTab } from "../src/screens/Students";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => setCopyBlocked(false));

async function studentsHtml() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const data = { ...emptyData, students: [{ id: "s1", firstName: "Ama", lastName: "Kouassi", name: "Ama Kouassi", grade: "Grade 3" }] };
  await act(async () => { root.render(<StudentsTab data={data} persist={() => {}} profile={{ id: "a1", role: "admin" }} isAdmin />); });
  const html = host.innerHTML;
  act(() => root.unmount()); host.remove();
  return html;
}

describe("copy guard", () => {
  it("is off by default and marks the page when on", () => {
    expect(copyBlocked()).toBe(false);
    setCopyBlocked(true);
    expect(document.documentElement.classList.contains("hub-no-copy")).toBe(true);
    setCopyBlocked(undefined);
    expect(document.documentElement.classList.contains("hub-no-copy")).toBe(false);
  });
  it("hides Print student record only when on", async () => {
    expect(await studentsHtml()).toContain("Print student record");
    setCopyBlocked(true);
    expect(await studentsHtml()).not.toContain("Print student record");
  });
});
