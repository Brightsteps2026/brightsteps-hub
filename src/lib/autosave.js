import { useEffect, useRef } from "react";

// Comments save by themselves while you type (Myri, 4 Dec 2026): about one second
// after the last key, again when you leave the box, and anything still pending
// when you close the page or move to another screen.

// For lists of comment boxes kept as { id: text } drafts.
// save(id, keepTyping) is called for every box that still has a draft.
export function useAutosaveMap(drafts, save, delay = 1000) {
  const d = useRef(drafts); d.current = drafts;
  const s = useRef(save); s.current = save;
  useEffect(() => {
    const ids = Object.keys(drafts);
    if (!ids.length) return undefined;
    const t = setTimeout(() => ids.forEach((id) => s.current(id, true)), delay);
    return () => clearTimeout(t);
  }, [drafts, delay]);
  useEffect(() => {
    const flush = () => Object.keys(d.current).forEach((id) => s.current(id, true));
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, []);
}

// For one value: save() is called about a second after it stops changing,
// as long as dirty is true, and once more when the box goes away.
export function useAutosaveValue(value, dirty, save, delay = 1000) {
  const s = useRef(save); s.current = save;
  const dRef = useRef(dirty); dRef.current = dirty;
  useEffect(() => {
    if (!dirty) return undefined;
    const t = setTimeout(() => s.current(), delay);
    return () => clearTimeout(t);
  }, [value, dirty, delay]);
  useEffect(() => {
    const flush = () => { if (dRef.current) s.current(); };
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, []);
}
