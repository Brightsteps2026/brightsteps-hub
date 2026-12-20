import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

// BrightPath (20 Dec 2026): families (parents and students) see it only once the admin turns it on.
// Kept apart from BrightPath.jsx so the menu doesn't load the whole screen.
export function useBrightPathOn() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    supabase.from("bp_settings").select("families_on").eq("id", 1).maybeSingle()
      .then(({ data }) => { if (live) setOn(!!data?.families_on); });
    return () => { live = false; };
  }, []);
  return on;
}
