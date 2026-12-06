// Classroom management course (Professional development, Dec 2026).
// Separate file because the Hub's security rules block inline scripts.
// Progress is kept in this browser and saved to the staff member's Hub account (sync.js).
document.addEventListener("DOMContentLoaded", async () => {
  if (window.bsPd) await window.bsPd.ready("bs-pd-cm-");
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("bs-pd-cm-" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("bs-pd-cm-" + k, JSON.stringify(v)); } catch (e) { /* private mode */ } if (window.bsPd) window.bsPd.changed(); }
  };

  // ---------- Progress through the modules ----------
  const MODS = ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9"];
  let done = store.get("done", []);
  function paintProgress() {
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
      paintProgress();
    });
  });
  paintProgress();

  // ---------- Self-check ----------
  const CHECK = [
    ["I greet students by name as they arrive.", "m1"],
    ["I know something personal about every student in my class.", "m1"],
    ["My students know exactly what to do in the first 2 minutes of a lesson.", "m2"],
    ["Transitions in my class take less than a minute.", "m2"],
    ["My class agreements are written positively and I refer to them every day.", "m3"],
    ["My instructions are short and specific, and I check they were understood.", "m3"],
    ["In my lessons, every student responds several times, not only those who raise their hand.", "m4"],
    ["I can see and scan the whole room, even while helping one group.", "m4"],
    ["I say many more positive than corrective things, and my praise names the exact behavior.", "m5"],
    ["When I correct, I start with a look, moving closer or a quiet word.", "m6"],
    ["I stay calm and avoid arguing in front of the class.", "m6"],
    ["For a student who keeps struggling, I look for the reason before deciding what to do.", "m7"]
  ];
  const LEVELS = [["Rarely", 0], ["Sometimes", 1], ["Usually", 2]];
  const NAMES = { m1: "Module 1 · Relationships", m2: "Module 2 · Routines", m3: "Module 3 · Expectations", m4: "Module 4 · Engagement", m5: "Module 5 · Acknowledging", m6: "Module 6 · Responding", m7: "Module 7 · Extra support" };
  const answers = store.get("check", {});
  $("selfcheck").innerHTML = CHECK.map((c, i) => `<div class="sc-row"><span>${esc(c[0])}</span><div class="rate" role="group" aria-label="${esc(c[0])}">${LEVELS.map(([l, v]) => `<button type="button" data-i="${i}" data-v="${v}" aria-pressed="${answers[i] === v}">${l}</button>`).join("")}</div></div>`).join("");
  $("selfcheck").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    const i = +b.dataset.i;
    answers[i] = +b.dataset.v;
    store.set("check", answers);
    b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
  }));
  $("sc-go").addEventListener("click", () => {
    const r = $("sc-result");
    const missing = CHECK.filter((_, i) => answers[i] === undefined).length;
    if (missing) { r.innerHTML = `<p style="margin:0">Answer all 12 statements first (${missing} left).</p>`; r.classList.add("show"); return; }
    const by = {};
    CHECK.forEach((c, i) => { by[c[1]] = (by[c[1]] || 0) + answers[i]; });
    const avg = Object.fromEntries(Object.entries(by).map(([m, s]) => [m, s / CHECK.filter((c) => c[1] === m).length]));
    const focus = Object.entries(avg).sort((a, b) => a[1] - b[1]).slice(0, 2).filter(([, v]) => v < 2);
    const strong = Object.entries(avg).filter(([, v]) => v === 2).map(([m]) => NAMES[m]);
    r.innerHTML = (focus.length
      ? `<p><b>Your two focus areas:</b> ${focus.map(([m]) => `<a href="#${m}">${NAMES[m]}</a>`).join(" and ")}. Read these carefully and choose them for your reflection on the Hub.</p>`
      : `<p><b>You rated yourself "Usually" everywhere.</b> Ask a colleague to observe you with the checklist in the 3-week plan to see if they agree.</p>`)
      + (strong.length ? `<p style="margin:0" class="small">Already strong: ${strong.join(", ")}.</p>` : "");
    r.classList.add("show");
  });

  // ---------- The response ladder ----------
  const RUNGS = [
    ["Tactical ignoring (for minor attention-seeking only)", "Choose not to react to small behavior like sighing or tapping, and praise the student as soon as they do the right thing. Never ignore anything unsafe, unkind or that stops others learning."],
    ["The look", "Eye contact, a pause, a small shake of the head. No words. The lesson keeps going."],
    ["Move closer", "Keep teaching while you walk over and stand near the student. Often enough on its own."],
    ["Name and redirect", "Say their name and what you want, then look away. <em>\"Yaw… eyes on the board, thanks.\"</em> Thanks, not please: it signals you expect it."],
    ["Rule reminder", "Point to the agreement, briefly. <em>\"Remember our agreement about listening. Thanks.\"</em>"],
    ["Quiet word", "Crouch beside them, speak privately. Describe, direct, and leave. <em>\"You're talking while I'm explaining. I need you facing this way and listening. I'll check in with you in a minute.\"</em>"],
    ["Directed choice", "Two acceptable options, calm tone. <em>\"You can work quietly here, or at the front table. Your choice.\"</em> Then walk away and give take-up time."],
    ["Clear consequence", "State it once, without threat, and follow through. <em>\"If you choose to keep disturbing your table, you'll finish this work with me at break.\"</em> Choose a logical consequence (see below)."],
    ["Follow up later", "When calm, a short private repair conversation. Contact the family if it is a pattern, and record it on the Hub."]
  ];
  const lad = $("ladder");
  lad.innerHTML = RUNGS.map((r, i) => `<button class="rung" aria-expanded="false" type="button"><span class="n">${i + 1}</span><span><b>${esc(r[0])}</b><span class="d">${r[1]}</span></span></button>`).join("");
  lad.querySelectorAll(".rung").forEach((b) => b.addEventListener("click", () => b.setAttribute("aria-expanded", b.getAttribute("aria-expanded") === "true" ? "false" : "true")));

  // ---------- Questions with feedback (situations and the check) ----------
  // Options are shuffled each time, so the right answer is never always in the same place.
  const shuffle = (q) => {
    const order = q.o.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    return { ...q, o: order.map((i) => q.o[i]), a: order.indexOf(q.a) };
  };
  function build(el, rawItems, onAnswer) {
    const items = rawItems.map(shuffle);
    el.innerHTML = items.map((q, i) => `<div class="q card" data-i="${i}">${q.t ? `<p class="tagline">${esc(q.t)}</p>` : ""}<p class="stem">${esc(q.q)}</p>${q.o.map((o, j) => `<button class="opt" type="button" data-j="${j}">${esc(o)}</button>`).join("")}<p class="fb" role="status"></p></div>`).join("");
    el.querySelectorAll(".q").forEach((box) => {
      const q = items[+box.dataset.i];
      box.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => {
        if (box.dataset.done) return;
        box.dataset.done = "1";
        const j = +b.dataset.j;
        b.classList.add(j === q.a ? "right" : "wrong");
        box.querySelectorAll(".opt")[q.a].classList.add("right");
        const fb = box.querySelector(".fb");
        fb.textContent = (j === q.a ? "Yes. " : "Not quite. ") + q.why;
        fb.classList.add("show");
        if (onAnswer) onAnswer(j === q.a);
      }));
    });
  }

  build($("scenarios"), [
    { t: "Pre-N", q: "Two children are pulling the same toy and one starts to cry.", o: ["Take the toy away and put it on a high shelf", "Get down to their level, name the feelings, and teach the words to ask for a turn", "Tell them both they will miss outdoor play"], a: 1, why: "Young children are still learning these skills. Name the feelings (\"You both want the truck\"), then teach and practice the words: \"Can I have a turn?\" A timer can help them take turns." },
    { t: "KG", q: "Every time you move from the carpet to the tables, it takes 5 minutes and some children run.", o: ["Shout louder so they hear you", "Teach the transition with interactive modeling, use a song, and practice it several times", "Keep them on the carpet all morning"], a: 1, why: "This is a routine problem, not a behavior problem. Model it, let children show it, practice it, and use a song that ends when the transition ends." },
    { t: "Grade 1", q: "A child keeps calling out answers without raising her hand.", o: ["Answer her every time so she stops", "Use a quick non-verbal signal, then praise her specifically as soon as she raises her hand", "Send her out of the room"], a: 1, why: "Least intrusive first. A finger to your lips or a raised-hand gesture, then specific praise when she does it right. Also try choral response so everyone can answer." },
    { t: "Grade 2", q: "During group work, a boy keeps tapping his pencil loudly while others work.", o: ["Stop the class and tell him off in front of everyone", "Walk over and stand near his table while you keep helping another group", "Ignore it for the rest of the lesson"], a: 1, why: "Proximity stops most low-level behavior without interrupting anyone's learning. Ignoring only works for minor attention-seeking, and this is disturbing others." },
    { t: "Grade 3", q: "A student says \"I wasn't talking, it was Ama!\" when you ask him to stop chatting.", o: ["Argue until he admits it", "Partial agreement: \"Maybe Ama was talking too. Right now I need you focused on question 3.\" Then walk away", "Give both students a punishment"], a: 1, why: "Don't get drawn into an argument. Acknowledge, redirect to the main issue, and give take-up time." },
    { t: "Grade 4", q: "One student often tears up his writing and says \"I can't do it\". It happens in writing lessons.", o: ["Give a bigger punishment each time", "Keep an ABC record, then make the first step smaller (sentence starters, a partner, drawing first)", "Let him skip writing"], a: 1, why: "The pattern suggests he is avoiding a task that feels too hard. Make it achievable, praise the effort, and build up gradually." },
    { t: "Grade 5", q: "Your transitions back from break take 10 minutes every day.", o: ["Complain to the class about how slow they are", "Precorrect before break, have a starter on the board, time the transition and set a class goal", "Cancel break"], a: 1, why: "Precorrection, a clear first task and a class goal turn the transition into a challenge students want to win." },
    { t: "Grade 6", q: "A student refuses to start the task and says it's boring, in front of the class.", o: ["Argue about why the task is important", "Give a quiet choice: start with question 1 or 2, and you'll check back in 3 minutes", "Send them out of the room alone"], a: 1, why: "A private, calm choice keeps their dignity and gets them started. Talk about the \"boring\" comment later, privately. Never leave a student unsupervised." },
    { t: "Grade 7", q: "A student answers back rudely when you correct him, and the class goes quiet to watch.", o: ["Raise your voice so everyone knows who is in charge", "Stay calm and brief: \"That's not how we speak to each other. We'll talk about it after the lesson.\" Then continue teaching", "Make a joke about him to the class"], a: 1, why: "Avoid a public power struggle. Name it, defer it, and follow up in private. Sarcasm and public humiliation damage the relationship and often make things worse." },
    { t: "Any class", q: "Your class is noisy and nobody notices your attention signal.", o: ["Talk over the noise", "Wait, keep the signal, narrate the students who respond, then re-teach and practice the signal later", "Turn the lights off and on angrily"], a: 1, why: "Never talk over students. Wait, praise those who respond (\"Table 2 is ready\"), and if it keeps failing, re-teach and practice the signal at a calm moment." },
    { t: "KG", q: "A child who is usually happy has been withdrawn all week and flinches when an adult comes near.", o: ["Note it in the class behavior log", "Speak to the DSL privately and straight away", "Wait a few more weeks to see"], a: 1, why: "This may be a wellbeing concern, not a behavior issue. It goes privately to the Designated Safeguarding Lead the same day." },
    { t: "Grade 3", q: "A student deliberately spills water on a classmate's drawing.", o: ["Make him stand in the corner for the rest of the morning", "Logical consequence: he helps clean up and finds a way to make it right with his classmate; a short repair conversation later", "Punish the whole table"], a: 1, why: "\"You break it, you fix it\" is related, respectful and reasonable. The repair conversation helps him understand the effect on his classmate." }
  ]);

  // ---------- The 15-question check ----------
  const QUIZ = [
    { q: "According to Kounin's research, what most separates effective classroom managers?", o: ["How strictly they punish misbehavior", "What they do to prevent misbehavior", "Their personality"], a: 1, why: "Kounin found that prevention (withitness, momentum, smooth transitions) made the difference." },
    { q: "What is the first step of interactive modeling?", o: ["Practice the routine with the class", "Say what you will model and why", "Give a consequence to anyone who gets it wrong"], a: 1, why: "Say what and why, model it, ask what students noticed, a student models, everyone practices, then reinforce." },
    { q: "Which class agreement is written most effectively?", o: ["No shouting", "Don't be rude", "We listen when someone is speaking"], a: 2, why: "Positive wording tells students what to do." },
    { q: "Which instruction follows the \"What to Do\" principle?", o: ["\"Pay attention!\"", "\"Pencils down, eyes on me.\"", "\"Stop messing about.\""], a: 1, why: "Specific, concrete, observable." },
    { q: "What is precorrection?", o: ["Correcting a student before the whole class", "Reminding students of the expectation just before a moment when it may go wrong", "Correcting homework before handing it back"], a: 1, why: "It prevents problems instead of reacting to them." },
    { q: "What did the 2018 study of greetings at the door find?", o: ["No measurable effect", "About 20% more time on task and less disruption", "It only worked with young children"], a: 1, why: "About 12 more minutes of focused work per hour, in middle school classes." },
    { q: "During direct teaching, roughly how many chances to respond per minute should students get?", o: ["About 3 to 5", "About 1 every 10 minutes", "Only when they raise their hand"], a: 0, why: "Frequent responses, mixing whole-class and individual, keep everyone engaged." },
    { q: "What is \"withitness\"?", o: ["Being up to date with technology", "Knowing what is happening in every part of the room, and students knowing you know", "Being friendly with students"], a: 1, why: "Scan often, position yourself to see everyone, move around." },
    { q: "Which is behavior-specific praise?", o: ["\"Good job!\"", "\"You checked your work before handing it in. That's how you catch mistakes.\"", "\"You're so clever.\""], a: 1, why: "Name the exact behavior and why it matters." },
    { q: "A student is chatting while you explain. What is a good first response?", o: ["The look, or moving closer", "A detention", "Calling the family immediately"], a: 0, why: "Use the least intrusive response that works." },
    { q: "What is take-up time?", o: ["Extra time on a test", "Moving away after a direction so the student can comply without losing face", "Time spent taking the register"], a: 1, why: "Standing over a student turns a direction into a contest." },
    { q: "Which is a logical consequence?", o: ["A student who spills paint helps clean it up", "A student who talks loses lunch", "The whole class loses break"], a: 0, why: "Related, respectful and reasonable. Never take away food, and never punish the whole class." },
    { q: "Where should a \"take a break\" spot be?", o: ["In the corridor", "Inside the classroom, where an adult can see the student", "In an empty room"], a: 1, why: "A child is never left alone or unsupervised." },
    { q: "A student keeps misbehaving in the same lessons. What should you do first?", o: ["Increase the punishment", "Keep an ABC record to find the pattern", "Move them to another class"], a: 1, why: "Understand what happens before and after before deciding what to try." },
    { q: "Where does a worry about a child's safety go?", o: ["In the general incident log", "Privately and the same day to the DSL", "In the weekly update to the family"], a: 1, why: "Safeguarding concerns go privately and straight to the Designated Safeguarding Lead." }
  ];
  let right = 0, answered = 0;
  function startQuiz() {
    right = 0; answered = 0; $("score").textContent = "";
    build($("quizbox"), QUIZ, (ok) => {
      answered++; if (ok) right++;
      $("score").textContent = answered === QUIZ.length
        ? `You scored ${right} out of ${QUIZ.length}. ${right >= 12 ? "Well done. Note this score for the Hub." : "Look back at the modules, then try again before you write your reflection."}`
        : `${answered} of ${QUIZ.length} answered`;
    });
  }
  startQuiz();
  $("quizreset").addEventListener("click", () => { startQuiz(); $("quiz").scrollIntoView({ behavior: "smooth" }); });

  // ---------- Praise counter ----------
  let pos = 0, neg = 0;
  function paintCount() {
    $("n-pos").textContent = pos; $("n-neg").textContent = neg;
    $("ratio").textContent = pos + neg === 0 ? "Tap to start counting."
      : neg === 0 ? `${pos} positive, no corrections yet.`
      : `${pos} positive for ${neg} correction${neg === 1 ? "" : "s"}: about ${(pos / neg).toFixed(1)} to 1. ${pos / neg >= 3 ? "Great balance." : "Look for more students doing the right thing."}`;
  }
  $("cnt-pos").addEventListener("click", () => { pos++; paintCount(); });
  $("cnt-neg").addEventListener("click", () => { neg++; paintCount(); });
  $("cnt-reset").addEventListener("click", () => { pos = 0; neg = 0; paintCount(); });

  // ---------- Age tabs ----------
  const tabs = document.querySelectorAll("#agetabs button");
  tabs.forEach((t) => t.addEventListener("click", () => {
    tabs.forEach((x) => x.setAttribute("aria-selected", x === t ? "true" : "false"));
    document.querySelectorAll("#m8 .panel").forEach((p) => p.classList.toggle("show", p.id === t.dataset.p));
  }));

  $("printbtn").addEventListener("click", () => window.print());
});
