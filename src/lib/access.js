// Small helpers the menu needs before any screen is opened. They live here (not in the
// big screen files) so the app can load those screens only when they are opened.
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import { GRADES } from "../data/constants";

const listOf = (v) => (Array.isArray(v) ? v : []);

// Pre-N Learning Journal.
export const DAILY_GRADES = ["Pre-N"];
export function staffDailyGrades(profile) {
  if (!profile) return [];
  if (profile.role === "admin") return DAILY_GRADES;
  if (!["teacher", "learning_assistant"].includes(profile.role)) return [];
  const mine = [...listOf(profile.grades_assigned), ...listOf(profile.assigned_grades), ...listOf(profile.assistant_grades), ...listOf(profile.diary_grades)];
  return DAILY_GRADES.filter((g) => mine.includes(g));
}

// Conferences.
export function meetingGrades(profile) {
  if (!profile) return [];
  if (profile.role === "admin") return GRADES;
  if (!["teacher", "learning_assistant"].includes(profile.role)) return [];
  const mine = [...listOf(profile.grades_assigned), ...listOf(profile.assigned_grades), ...listOf(profile.assistant_grades)];
  return GRADES.filter((g) => mine.includes(g));
}

// School fees.
export function useFeesAccess(profile) {
  const [access, setAccess] = useState({ office: false, family: false });
  useEffect(() => {
    let live = true;
    // Accountant: sees all tuition, read only (Myri, 20 Nov 2026)
    if (profile?.role === "accountant") {
      setAccess({ office: true, family: false, readOnly: true });
      return;
    }
    if (!profile?.id || !["admin", "parent"].includes(profile.role)) {
      setAccess({ office: false, family: false });
      return;
    }
    (async () => {
      if (profile.role === "admin") {
        const { data } = await supabase.from("tuition_office").select("user_id").eq("user_id", profile.id).maybeSingle();
        if (live) setAccess({ office: !!data, family: false });
      } else {
        const { count } = await supabase.from("tuition_families").select("id", { count: "exact", head: true });
        if (live) setAccess({ office: false, family: (count || 0) > 0 });
      }
    })();
    return () => { live = false; };
  }, [profile?.id, profile?.role]);
  return access;
}

// Finance (Myri, 7 Dec 2026): only people in finance_office (Ms Myriam approves, Mr Kouamé records).
export function useFinanceAccess(profile) {
  const [access, setAccess] = useState({ office: false, approver: false, payrollOnly: false });
  useEffect(() => {
    let live = true;
    if (!profile?.id || !["admin", "accountant"].includes(profile.role)) {
      setAccess({ office: false, approver: false, payrollOnly: false });
      return;
    }
    (async () => {
      // payroll_only (Mr Patrick, 17 Dec 2026): sees Payroll, not the rest of Finance.
      const { data } = await supabase.from("finance_office").select("approver, payroll_only").eq("user_id", profile.id).maybeSingle();
      if (live) setAccess({ office: !!data, approver: !!data?.approver, payrollOnly: !!data?.payroll_only });
    })();
    return () => { live = false; };
  }, [profile?.id, profile?.role]);
  return access;
}

// My payslips (Dec 2026): any staff member with at least one paid payslip or statement.
export function useHasPayslips(profile) {
  const [has, setHas] = useState(false);
  useEffect(() => {
    let live = true;
    if (!profile?.id || ["parent", "student", "viewer", "bus"].includes(profile.role)) { setHas(false); return; }
    supabase.from("payroll_lines").select("id, payroll_runs!inner(status)", { count: "exact", head: true })
      .eq("profile_id", profile.id).eq("payroll_runs.status", "paid")
      .then(({ count, error }) => { if (live) setHas(!error && (count || 0) > 0); });
    return () => { live = false; };
  }, [profile?.id, profile?.role]);
  return has;
}

// School bus.
export function useBusAccess(profile) {
  const [access, setAccess] = useState({ office: false, family: false });
  useEffect(() => {
    let live = true;
    // A staff member the admin allowed to mark children at school (profiles.bus_helper).
    if (profile?.id && profile.bus_helper && ["teacher", "learning_assistant", "accountant"].includes(profile.role)) {
      setAccess({ office: false, family: false, helper: true });
      return;
    }
    if (!profile?.id || !["admin", "parent"].includes(profile.role)) {
      setAccess({ office: false, family: false });
      return;
    }
    if (profile.role === "admin") {
      setAccess({ office: true, family: false });
      return;
    }
    (async () => {
      // The database only returns this parent's own children who are switched on.
      const { count, error } = await supabase.from("bus_riders").select("student_id", { count: "exact", head: true });
      if (live) setAccess({ office: false, family: !error && (count || 0) > 0 });
    })();
    return () => { live = false; };
  }, [profile?.id, profile?.role, profile?.bus_helper]);
  return access;
}

// Uniforms (23 Dec 2026): the admin, and parents who have at least one uniform receipt.
export function useUniformAccess(profile) {
  const [access, setAccess] = useState({ office: false, family: false });
  useEffect(() => {
    let live = true;
    const office = profile?.role === "admin" && !profile?.look_only;
    setAccess({ office, family: false });
    if (profile?.role === "parent") {
      supabase.from("uniform_sales").select("id", { count: "exact", head: true })
        .then(({ count, error }) => { if (live) setAccess({ office: false, family: !error && (count || 0) > 0 }); });
    }
    return () => { live = false; };
  }, [profile?.id, profile?.role, profile?.look_only]);
  return access;
}
