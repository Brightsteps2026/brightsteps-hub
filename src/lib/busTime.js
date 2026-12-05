// Minutes after midnight -> "7:05" (bus screens).
export function minsToTime(m, round5 = false) {
  if (m == null) return "";
  const v = round5 ? Math.round(m / 5) * 5 : m;
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
}
