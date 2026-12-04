import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

// Children a teacher was given one by one, outside her own class (staff_student_access,
// supabase/staff-student-access.sql, 4 Dec 2026). E.g. Ms Elizabeth (Pre-N) -> Matteo (PreK).
// Returns { grades: ["PreK"], only: { PreK: ["<student uuid>"] } }.
// In those grades the teacher works only on these children.
export function useExtraChildren(profile) {
  const [extra, setExtra] = useState({ grades: [], only: {} });
  useEffect(() => {
    let alive = true;
    if (!profile?.id || profile.role !== "teacher") { setExtra({ grades: [], only: {} }); return undefined; }
    supabase.from("staff_student_access").select("student_id, students(grade)").eq("user_id", profile.id)
      .then(({ data, error }) => {
        if (!alive || error) return;
        const only = {};
        (data || []).forEach((r) => {
          const g = r.students?.grade;
          if (g) (only[g] = only[g] || []).push(r.student_id);
        });
        setExtra({ grades: Object.keys(only), only });
      });
    return () => { alive = false; };
  }, [profile?.id, profile?.role]);
  return extra;
}

// Keep only the allowed children in a grade the teacher reaches through extra access.
export function limitToExtra(list, grade, extra, ownGrades) {
  if (!extra?.only?.[grade] || (ownGrades || []).includes(grade)) return list;
  return (list || []).filter((s) => extra.only[grade].includes(s.id));
}

// Screens below SchoolGradebook read the limits from here (no prop threading).
export const ExtraChildrenContext = createContext({ extra: { grades: [], only: {} }, own: [] });
export function useScopeStudents() {
  const { extra, own } = useContext(ExtraChildrenContext);
  return (list, grade) => limitToExtra(list, grade, extra, own);
}
