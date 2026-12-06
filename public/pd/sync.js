// Saves a course's progress to the staff member's Hub account (Myri, 6 Dec 2026),
// so they can stop and continue later on any phone or computer.
// Loaded before each course script. It uses the Hub sign-in already in this browser.
// If the person is not signed in (or the save fails), progress stays on this device
// and is sent the next time they open the course while signed in.
(function () {
  const URL = "https://dduneischfnehmkfnuik.supabase.co";
  const KEY = "sb_publishable_CpZ7Pf7mMDxGVP3A6J4ptw_9pzVJLQk";
  const AUTH = "sb-dduneischfnehmkfnuik-auth-token";
  const course = (location.pathname.split("/").pop() || "").replace(/\.html$/, "").toLowerCase();
  let prefix = "";
  let timer = null;
  let statusEl = null;

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  };

  function session() {
    try {
      const s = JSON.parse(ls.get(AUTH) || "null");
      if (!s || !s.access_token || !s.user) return null;
      if (s.expires_at && s.expires_at * 1000 < Date.now() + 30000) return null;
      return s;
    } catch (e) { return null; }
  }

  function headers(s) {
    return { apikey: KEY, Authorization: "Bearer " + s.access_token, "Content-Type": "application/json" };
  }

  // Everything this course keeps in the browser, as one object.
  function localState() {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix) && k !== prefix + "_t") out[k.slice(prefix.length)] = JSON.parse(localStorage.getItem(k));
      }
    } catch (e) { /* ignore */ }
    return out;
  }

  function status(text, ok) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.style.color = ok ? "var(--ok)" : "var(--mut)";
  }

  async function push(keepalive) {
    const s = session();
    if (!s || !course) { status("Saved on this device. Sign in to the Hub to keep your progress on all your devices.", false); return; }
    const state = localState();
    state._total = document.querySelectorAll("#nav a[data-m]").length;
    try {
      const r = await fetch(URL + "/rest/v1/pd_course_progress?on_conflict=staff_id,course", {
        method: "POST",
        keepalive: !!keepalive,
        headers: { ...headers(s), Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ staff_id: s.user.id, course, state, updated_at: new Date().toISOString() })
      });
      if (!r.ok) throw new Error(r.status);
      ls.set(prefix + "_synced", ls.get(prefix + "_t") || "0");
      status("Progress saved to your Hub account. You can continue later on any device.", true);
    } catch (e) {
      status("Saved on this device. It will be sent to your Hub account next time.", false);
    }
  }

  // Called by the course whenever something changes.
  function changed() {
    if (!prefix) return;
    ls.set(prefix + "_t", String(Date.now()));
    clearTimeout(timer);
    timer = setTimeout(() => push(false), 800);
  }

  // Remember the last module reached, to offer "Continue where you left off".
  function trackPlace() {
    const mods = Array.from(document.querySelectorAll("section.mod[id]"));
    if (!("IntersectionObserver" in window) || !mods.length) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const id = en.target.id;
        if (JSON.parse(ls.get(prefix + "last") || "null") === id) return;
        ls.set(prefix + "last", JSON.stringify(id));
        changed();
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    mods.forEach((m) => io.observe(m));
  }

  function offerResume() {
    const last = JSON.parse(ls.get(prefix + "last") || "null");
    const target = last && document.getElementById(last);
    if (!target || location.hash) return;
    const link = document.querySelector(`#nav a[href="#${last}"]`);
    const name = (link ? link.textContent : (target.querySelector("h2") || {}).textContent || "").trim();
    const box = document.createElement("div");
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Continue the course");
    box.style.cssText = "display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:14px 0 0";
    const btn = document.createElement("a");
    btn.className = "btn";
    btn.href = "#" + last;
    btn.textContent = "Continue where you left off" + (name ? ": " + name : "");
    btn.style.textDecoration = "none";
    box.appendChild(btn);
    const hero = document.querySelector(".hero .wrap") || document.querySelector(".hero");
    if (hero) hero.appendChild(box);
  }

  // Keeps the Hub from signing out while someone is reading a course in another tab.
  let lastBeat = 0;
  function beat() {
    if (Date.now() - lastBeat < 30000) return;
    lastBeat = Date.now();
    ls.set("bs-hub-activity", String(lastBeat));
  }
  ["mousemove", "mousedown", "keydown", "touchstart", "scroll"].forEach((e) => window.addEventListener(e, beat, { passive: true }));

  // Called once by the course before it reads its saved progress.
  async function ready(p) {
    prefix = p;
    const bar = document.querySelector(".progress");
    if (bar) {
      statusEl = document.createElement("p");
      statusEl.setAttribute("role", "status");
      statusEl.style.cssText = "margin:0;padding:6px max(5vw,16px);font-size:13px;color:var(--mut)";
      bar.insertAdjacentElement("afterend", statusEl);
    }
    const s = session();
    if (s && course) {
      try {
        const r = await fetch(URL + "/rest/v1/pd_course_progress?select=state,updated_at&course=eq." + encodeURIComponent(course) + "&staff_id=eq." + s.user.id, { headers: headers(s) });
        if (r.ok) {
          const row = (await r.json())[0];
          const localT = +(ls.get(prefix + "_t") || 0);
          const unsent = localT > +(ls.get(prefix + "_synced") || 0);
          if (row && (!unsent || new Date(row.updated_at).getTime() > localT)) {
            Object.entries(row.state || {}).forEach(([k, v]) => { if (k[0] !== "_") ls.set(prefix + k, JSON.stringify(v)); });
            const t = String(new Date(row.updated_at).getTime());
            ls.set(prefix + "_t", t); ls.set(prefix + "_synced", t);
            status("Progress loaded from your Hub account.", true);
          } else if (unsent || !row) {
            if (Object.keys(localState()).length) push(false); else status("Your progress will be saved to your Hub account.", true);
          }
        } else {
          status("Saved on this device.", false);
        }
      } catch (e) { status("Saved on this device. It will be sent to your Hub account next time.", false); }
    } else {
      status("Saved on this device. Sign in to the Hub to keep your progress on all your devices.", false);
    }
    offerResume();
    trackPlace();
    window.addEventListener("pagehide", () => { if (timer) { clearTimeout(timer); push(true); } });
  }

  window.bsPd = { ready, changed };
})();
