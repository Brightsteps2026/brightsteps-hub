import { COLORS } from "./tokens";

// Small "Saving… / Saved" line under a comment box (4 Dec 2026).
export default function SaveState({ state }) {
  if (!state) return null;
  const txt = state === "saving" ? "Saving…" : state === "error" ? "Not saved. Check your connection and type again." : "Saved";
  return <p style={{ margin: "4px 0 0", fontSize: 12, color: state === "error" ? COLORS.bad : state === "saved" ? COLORS.ok : COLORS.muted }}>{txt}</p>;
}
