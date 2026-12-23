import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { buildEmails, MONTH_PRICE } from "../supabase/functions/notify-canteen-reminder/template.js";
const row = (o) => ({ email: "a@x.ci", stage: "first", for_month: "2027-01-01", due_on: "2027-01-08", resumes_on: "2027-01-11", student_name: "Ama <K>", grade: "Grade 2", ...o });
describe("canteen reminder emails", () => {
  it("sends one email per parent with all the children and the total", () => {
    const out = buildEmails([row(), row({ email: "b@x.ci" }), row({ email: "A@x.ci", student_name: "Yao K", grade: "Pre-N" })]);
    expect(out).toHaveLength(2);
    for (const t of ["Yao K", "100,000&nbsp;FCFA", "100&nbsp;000&nbsp;FCFA", "Friday, January&nbsp;8,&nbsp;2027", "vendredi 8&nbsp;janvier&nbsp;2027", "Monday, January 11", "your children", "07 10 11 01 33", "receipt-logo.png"]) expect(out[0].html).toContain(t);
    expect(out[0].html).not.toMatch(/BNI|CI092|undefined|NaN|<K>/);
    expect(out[1].html).toContain("your child from");
  });
  it("second notice, and an ordinary month without the break sentences", () => {
    expect(buildEmails([row({ stage: "second" })])[0].subject).toBe("January canteen payment: second notice / Cantine de janvier : deuxième avis");
    const april = buildEmails([row({ for_month: "2027-04-01", due_on: "2027-04-05", resumes_on: null })])[0];
    expect(april.subject).toBe("April canteen payment / Paiement de la cantine d'avril");
    expect(april.html).toContain("Monday, April&nbsp;5,&nbsp;2027");
    expect(april.html).not.toMatch(/holiday|congés|resumes|null/);
  });
  it("uses the same price as the canteen page", () => {
    expect(fs.readFileSync("src/CanteenTab.jsx", "utf8")).toContain(`month: ${MONTH_PRICE},`);
  });
});
