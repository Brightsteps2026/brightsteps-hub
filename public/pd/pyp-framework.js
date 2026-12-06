// Understanding the PYP framework (internal staff course, Dec 2026).
// Separate file because the Hub's security rules block inline scripts.
// Progress is kept in this browser and saved to the staff member's Hub account (sync.js).
document.addEventListener("DOMContentLoaded", async () => {
  if (window.bsPd) await window.bsPd.ready("bs-pd-pyp-");
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("bs-pd-pyp-" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("bs-pd-pyp-" + k, JSON.stringify(v)); } catch (e) { /* private mode */ } if (window.bsPd) window.bsPd.changed(); }
  };

  // ---------- Progress ----------
  const MODS = ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9"];
  let done = store.get("done", []);
  function paint() {
    $("bar").style.width = Math.round((done.length / MODS.length) * 100) + "%";
    document.querySelectorAll("#nav a[data-m]").forEach((a) => a.classList.toggle("done", done.includes(a.dataset.m)));
    document.querySelectorAll(".markdone").forEach((b) => {
      const on = done.includes(b.dataset.done);
      b.classList.toggle("is-done", on);
      b.classList.toggle("ghost", !on);
      b.textContent = on ? "Read ✓" : b.dataset.label;
    });
  }
  document.querySelectorAll(".markdone").forEach((b) => {
    b.dataset.label = b.textContent;
    b.addEventListener("click", () => {
      const m = b.dataset.done;
      done = done.includes(m) ? done.filter((x) => x !== m) : [...done, m];
      store.set("done", done);
      paint();
    });
  });
  paint();

  // ---------- Learner profile (BrightSteps' own wording) ----------
  const LP = [
    ["Inquirers", "Curious, ask questions, know how to find things out.", "KG: asks \"why?\" about the rain and helps plan how to find out. Grade 5: designs a small investigation."],
    ["Knowledgeable", "Build real understanding of ideas that matter, locally and globally.", "Grade 2: explains how the local market works. Grade 6: links a news story to what the class studied."],
    ["Thinkers", "Think critically and creatively to solve problems and make good decisions.", "Grade 1: tries a second way when the tower falls. Grade 4: compares two solutions and explains the better one."],
    ["Communicators", "Express ideas confidently in more than one language and in many forms; listen well.", "PreK: uses words, not hands, to ask for a turn. Grade 3: presents to the class and answers questions."],
    ["Principled", "Act honestly and fairly; take responsibility for their actions.", "Grade 2: owns up to breaking the ruler. Grade 7: cites sources and doesn't copy."],
    ["Open-minded", "Appreciate their own culture and are open to other people's views and ways of life.", "KG: tries food from a classmate's culture. Grade 6: changes their mind after hearing a strong argument."],
    ["Caring", "Show empathy and respect; want to make a positive difference.", "Pre-N: comforts a crying friend. Grade 4: organizes a way to include a new student."],
    ["Risk-takers", "Approach new things with courage and thought; keep going after mistakes.", "Grade 1: reads aloud for the first time. Grade 5: shares an unusual idea in a group."],
    ["Balanced", "Look after their mind, body and feelings, and balance work and rest.", "KG: knows when to use the calm corner. Grade 6: plans homework around football practice."],
    ["Reflective", "Think about their learning and themselves, to grow.", "Grade 2: says what helped them learn in the portfolio. Grade 7: sets a goal after a test."]
  ];
  $("lp").innerHTML = LP.map((a) => `<button type="button" class="rung" aria-expanded="false"><span><b>${esc(a[0])}</b><span class="d">${esc(a[1])}<br><em>${esc(a[2])}</em></span></span></button>`).join("");
  $("lp").querySelectorAll(".rung").forEach((b) => b.addEventListener("click", () => b.setAttribute("aria-expanded", b.getAttribute("aria-expanded") === "true" ? "false" : "true")));

  // ---------- Concept lens ----------
  const TOPICS = {
    "Water": [
      ["Form", "What is water like? Where do we find it around Grand-Bassam: sea, lagoon, rain, tap?"],
      ["Function", "How does water get to our homes? How does the body use water?"],
      ["Causation", "Why is the lagoon brown after heavy rain? Why do some families lack clean water?"],
      ["Change", "How does water change (ice, water, vapor)? How has access to water changed in our town?"],
      ["Connection", "How are water, health and farming connected?"],
      ["Perspective", "How do a fisherman, a farmer and a city family see the lagoon differently?"],
      ["Responsibility", "What can we do at school and at home to save and protect water?"]
    ],
    "Markets": [
      ["Form", "What does a market look like? What do people sell and buy?"],
      ["Function", "How does a market work? How are prices decided?"],
      ["Causation", "Why do prices go up? Why are some stalls busier than others?"],
      ["Change", "How have markets changed from our grandparents' time to mobile money?"],
      ["Connection", "How does a market connect farmers, sellers, transport and buyers?"],
      ["Perspective", "What does a good deal mean to a seller? To a buyer?"],
      ["Responsibility", "What are our responsibilities as fair buyers and sellers?"]
    ],
    "Family": [
      ["Form", "What do families look like? Who is in our families?"],
      ["Function", "What do families do for each other?"],
      ["Causation", "Why do families have different traditions?"],
      ["Change", "How do families change when a baby is born or someone moves away?"],
      ["Connection", "How are our families connected to our community?"],
      ["Perspective", "How might a grandparent and a child see a family celebration differently?"],
      ["Responsibility", "What are our responsibilities in our family?"]
    ]
  };
  const tabs = $("lenstopics");
  tabs.innerHTML = Object.keys(TOPICS).map((t, i) => `<button type="button" role="tab" aria-selected="${i === 0}" data-t="${esc(t)}">${esc(t)}</button>`).join("");
  const showLens = (t) => {
    $("lensout").innerHTML = `<table><thead><tr><th>Concept</th><th>Inquiry question about ${esc(t.toLowerCase())}</th></tr></thead><tbody>${TOPICS[t].map(([c, q]) => `<tr><td><b>${esc(c)}</b></td><td>${esc(q)}</td></tr>`).join("")}</tbody></table>`;
    tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", b.dataset.t === t ? "true" : "false"));
  };
  tabs.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => showLens(b.dataset.t)));
  showLens("Water");

  // ---------- Check ----------
  const shuffle = (q) => {
    const order = q.o.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    return { ...q, o: order.map((i) => q.o[i]), a: order.indexOf(q.a) };
  };
  const QUIZ = [
    { q: "For which ages is the PYP designed?", o: ["3 to 12", "6 to 16", "11 to 16"], a: 0, why: "The PYP covers ages 3 to 12; the MYP covers 11 to 16." },
    { q: "How should BrightSteps describe its curriculum to families today?", o: ["As the IB PYP", "As inquiry-based learning", "As an IB candidate school"], a: 1, why: "Only authorized IB World Schools can say they offer the PYP. We are not a candidate school." },
    { q: "Which is one of the ten learner profile attributes?", o: ["Obedient", "Risk-taker", "Competitive"], a: 1, why: "Inquirers, knowledgeable, thinkers, communicators, principled, open-minded, caring, risk-takers, balanced, reflective." },
    { q: "Should the learner profile attributes be graded?", o: ["Yes, each term", "No, they are a shared language and aspiration", "Only from Grade 3"], a: 1, why: "We assess ATL, SEL and Life skills; the profile is the language behind them." },
    { q: "What are the three parts of the PYP framework?", o: ["Reading, writing, math", "The learner, learning and teaching, the learning community", "Themes, subjects, exams"], a: 1, why: "Everything else sits inside these three." },
    { q: "Agency in the PYP means…", o: ["Students decide everything", "Students have voice, choice and ownership in their learning", "Students work alone"], a: 1, why: "The teacher still plans and teaches; students get real opportunities to shape their learning." },
    { q: "How many units of inquiry does a grade with students aged 6 and above have each year?", o: ["Four", "Six, one per theme", "Ten"], a: 1, why: "Ages 3 to 6: at least four, including Who we are and How we express ourselves." },
    { q: "Which question goes with the concept of causation?", o: ["What is it like?", "Why is it like this?", "What are the points of view?"], a: 1, why: "Form: what is it like? Perspective: what are the points of view?" },
    { q: "Which is a strong central idea?", o: ["Animals", "We will learn about markets", "Living things depend on each other and on their environment to survive"], a: 2, why: "A central idea is a true, transferable statement of understanding, not a topic." },
    { q: "Which is NOT one of the five ATL skill categories?", o: ["Research skills", "Self-management skills", "Memorization skills"], a: 2, why: "Thinking, research, communication, social and self-management." },
    { q: "What is the PYP exhibition?", o: ["An end-of-year exam", "A long collaborative inquiry in the final PYP year, shared with the community", "An art show"], a: 1, why: "It brings together themes, concepts, ATL, the learner profile and action." },
    { q: "Does completing this course make a teacher IB-trained?", o: ["Yes", "No: official IB workshops are required during candidacy", "Only with a certificate"], a: 1, why: "This is BrightSteps' internal course, not official IB professional development." }
  ];
  let right = 0, answered = 0;
  function build() {
    right = 0; answered = 0; $("score").textContent = "";
    const items = QUIZ.map(shuffle);
    const el = $("quizbox");
    el.innerHTML = items.map((q, i) => `<div class="q card" data-i="${i}"><p class="stem">${esc(q.q)}</p>${q.o.map((o, j) => `<button class="opt" type="button" data-j="${j}">${esc(o)}</button>`).join("")}<p class="fb" role="status"></p></div>`).join("");
    el.querySelectorAll(".q").forEach((box) => {
      const q = items[+box.dataset.i];
      box.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => {
        if (box.dataset.done) return;
        box.dataset.done = "1";
        const j = +b.dataset.j, ok = j === q.a;
        b.classList.add(ok ? "right" : "wrong");
        box.querySelectorAll(".opt")[q.a].classList.add("right");
        const fb = box.querySelector(".fb");
        fb.textContent = (ok ? "Yes. " : "Not quite. ") + q.why;
        fb.classList.add("show");
        answered++; if (ok) right++;
        $("score").textContent = answered === QUIZ.length
          ? `You scored ${right} out of ${QUIZ.length}. ${right >= 10 ? "Well done. Note this score for the Hub." : "Look back at the modules, then try again."}`
          : `${answered} of ${QUIZ.length} answered`;
      }));
    });
  }
  build();
  $("quizreset").addEventListener("click", () => { build(); $("quiz").scrollIntoView({ behavior: "smooth" }); });
});
