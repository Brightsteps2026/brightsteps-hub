// No print or download buttons for look-only accounts (Mr Patrick; Myri, 27 Dec 2026).
// App.jsx sets this from the account; screens hide their Print / Download buttons with copyBlocked(),
// and styles.css blanks the page if the browser's own Print is used.
// This stops easy bulk copying only. It can't stop screenshots: what an account can read is decided in the database.
let blocked = false;
export function setCopyBlocked(value) {
  blocked = value === true;
  if (typeof document !== "undefined") document.documentElement.classList.toggle("hub-no-copy", blocked);
}
export const copyBlocked = () => blocked;
