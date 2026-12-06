// Supporting students learning in English (BrightSteps staff course, Dec 2026).
// Separate file because the Hub's security rules block inline scripts.
// Progress is kept in this browser and saved to the staff member's Hub account (sync.js).
document.addEventListener("DOMContentLoaded", async () => {
  if (window.bsPd) await window.bsPd.ready("bs-pd-ell-");
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("bs-pd-ell-" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("bs-pd-ell-" + k, JSON.stringify(v)); } catch (e) { /* private mode */ } if (window.bsPd) window.bsPd.changed(); }
  };
  const tabsOf = (el, items, selected, onPick) => {
    el.innerHTML = items.map(([k, label]) => `<button type="button" role="tab" aria-selected="${k === selected}" data-k="${esc(k)}">${esc(label)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
      el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", x === b ? "true" : "false"));
      onPick(b.dataset.k);
    }));
  };

  // ---------- Progress ----------
  const MODS = ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9", "m10"];
  let done = store.get("done", []);
  function paint() {
    $("bar").style.width = Math.round((done.length / MODS.length) * 100) + "%";
    document.querySelectorAll("#nav a[data-m]").forEach((a) => a.classList.toggle("done", done.includes(a.dataset.m)));
    document.querySelectorAll(".markdone").forEach((b) => {
      const on = done.includes(b.dataset.done);
      b.classList.toggle("is-done", on);
      b.classList.toggle("ghost", !on);
      b.textContent = on ? "Done ✓" : b.dataset.label;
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

  // ---------- Self-check ----------
  const CHECK = [
    ["I know which languages each of my students speaks at home.", "m1"],
    ["I let new students listen and answer without words at first, without forcing them to speak.", "m1"],
    ["I plan support for academic language even for students who chat easily in English.", "m2"],
    ["I can describe what each student can do in English, not only what they can't.", "m3"],
    ["I ask questions at different language levels about the same content.", "m3"],
    ["I use objects, pictures, gestures and modeling, not only words, to explain.", "m4"],
    ["I check understanding without asking \"Do you understand?\".", "m4"],
    ["I choose and teach 5 to 8 key words per lesson, with a word wall.", "m5"],
    ["Every student talks about the content in English several times per lesson, with a sentence frame.", "m6"],
    ["I wait at least 3 seconds after asking a question.", "m6"],
    ["Before students write, we build a text together.", "m7"],
    ["My lessons have a language objective as well as a content objective.", "m8"],
    ["I grade the content separately from the English in subject tasks.", "m8"],
    ["I give families practical ideas that respect their home language.", "m9"]
  ];
  const LEVELS = [["Rarely", 0], ["Sometimes", 1], ["Usually", 2]];
  const NAMES = { m1: "Module 1 · Our students", m2: "Module 2 · How a language is learned", m3: "Module 3 · Levels", m4: "Module 4 · Understandable input", m5: "Module 5 · Vocabulary", m6: "Module 6 · Talk", m7: "Module 7 · Reading and writing", m8: "Module 8 · Objectives and feedback", m9: "Module 9 · Home languages" };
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
    if (missing) { r.innerHTML = `<p style="margin:0">Answer all ${CHECK.length} statements first (${missing} left).</p>`; r.classList.add("show"); return; }
    const by = {}, n = {};
    CHECK.forEach((c, i) => { by[c[1]] = (by[c[1]] || 0) + answers[i]; n[c[1]] = (n[c[1]] || 0) + 1; });
    const avg = Object.entries(by).map(([m, s]) => [m, s / n[m]]);
    const focus = avg.slice().sort((a, b) => a[1] - b[1]).slice(0, 2).filter(([, v]) => v < 2);
    const strong = avg.filter(([, v]) => v === 2).map(([m]) => NAMES[m]);
    r.innerHTML = (focus.length
      ? `<p><b>Your two focus areas:</b> ${focus.map(([m]) => `<a href="#${m}">${NAMES[m]}</a>`).join(" and ")}. Read these carefully and choose them for your reflection on the Hub.</p>`
      : `<p><b>You rated yourself "Usually" everywhere.</b> Ask a colleague to observe you with the checklist in the 3-week plan to see if they agree.</p>`)
      + (strong.length ? `<p style="margin:0" class="small">Already strong: ${strong.join(", ")}.</p>` : "");
    r.classList.add("show");
  });

  // ---------- Levels (WIDA names; BrightSteps' own descriptions) ----------
  const LV = [
    ["1", "1 Entering", "Understands little English yet. May be silent. Recognizes some everyday words, especially with pictures.",
      "Pictures, objects, gestures, a buddy who shares their language, labels around the room, total physical response, short repeated routines.",
      "Point to… Show me… Yes or no? Draw it.", "A Grade 1 student new to English points to the correct picture of a shadow and says \"sun\"."],
    ["2", "2 Emerging", "Uses single words and short phrases. Follows simple instructions with support. Understands more than they can say.",
      "Word banks with pictures, either/or questions, simple frames (\"I see ___.\"), labeled diagrams, partner work.",
      "Is it ___ or ___? Which one…? Name it.", "A Grade 3 student labels a plant diagram from a word bank and says \"Roots drink water\"."],
    ["3", "3 Developing", "Speaks and writes in simple sentences, with errors that sometimes get in the way of meaning. Copes with everyday classroom talk.",
      "Sentence frames, graphic organizers, pre-taught vocabulary, models of the writing expected, wait time.",
      "What…? Where…? When…? Describe… Tell me the steps.", "A Grade 5 student writes four sentences about the water cycle using \"first, then\", with some verb errors."],
    ["4", "4 Expanding", "Speaks fluently in everyday situations and uses some subject vocabulary. Errors rarely block meaning. Academic texts are still hard.",
      "Teaching of Tier 2 words, frames for explaining and comparing, model texts, feedback on one language pattern.",
      "How…? Why…? Compare… Explain…", "A Grade 6 student explains a ratio problem to a partner, but writes a short, informal paragraph."],
    ["5", "5 Bridging", "Uses English across subjects close to grade level, with some gaps in complex structures and technical vocabulary.",
      "Discipline-specific vocabulary, sophisticated frames for argument, model texts deconstructed together, targeted feedback.",
      "What is your evidence? What would happen if…? Justify…", "A Grade 7 student writes an argument with a clear claim and evidence, but repeats the same linking words."],
    ["6", "6 Reaching", "Uses English as well as peers of the same age in all subjects.",
      "The same high-quality teaching as everyone. Keep watching academic writing.",
      "Any question you ask the class.", "A Grade 4 student reads, discusses and writes like classmates whose home language is English."]
  ];
  const showLevel = (k) => {
    const l = LV.find((x) => x[0] === k);
    $("levelout").innerHTML = `<div class="card"><strong>${esc(l[1])}</strong>
      <p><b>What you might notice:</b> ${esc(l[2])}</p>
      <p><b>What helps:</b> ${esc(l[3])}</p>
      <p><b>Questions they can answer:</b> ${esc(l[4])}</p>
      <p class="small" style="margin-top:6px">Example: ${esc(l[5])}</p></div>`;
  };
  tabsOf($("leveltabs"), LV.map((l) => [l[0], l[1]]), "1", showLevel);
  showLevel("1");

  // ---------- Cognates and false friends ----------
  const WORDS = [
    ["actually", false, "Actually means in fact (en fait). Actuellement means currently (currently, now)."],
    ["important", true, "Same meaning in both languages."],
    ["library", false, "A library lends books (bibliothèque). A librairie is a bookshop."],
    ["observation", true, "Same meaning in both languages."],
    ["eventually", false, "Eventually means in the end (finalement). Éventuellement means possibly."],
    ["community", true, "Community and communauté mean the same thing."],
    ["to attend", false, "To attend means to go to (assister à). Attendre means to wait."],
    ["energy", true, "Energy and énergie mean the same thing."],
    ["sensible", false, "Sensible means reasonable (raisonnable). Sensible in French means sensitive."],
    ["to compare", true, "To compare and comparer mean the same thing."],
    ["college", false, "In the US, college is university. Collège is middle school."],
    ["environment", true, "Environment and environnement mean the same thing (note the spelling)."]
  ];
  let cogRight = 0, cogDone = 0;
  $("cognates").innerHTML = WORDS.map((w, i) => `<div class="q card" data-i="${i}"><p class="stem">${esc(w[0])}</p><button class="opt" type="button" data-v="1">True friend</button><button class="opt" type="button" data-v="0">False friend</button><p class="fb" role="status"></p></div>`).join("");
  $("cognates").querySelectorAll(".q").forEach((box) => {
    const w = WORDS[+box.dataset.i];
    box.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => {
      if (box.dataset.done) return;
      box.dataset.done = "1";
      const ok = (b.dataset.v === "1") === w[1];
      b.classList.add(ok ? "right" : "wrong");
      box.querySelectorAll(".opt").forEach((x) => { if ((x.dataset.v === "1") === w[1]) x.classList.add("right"); });
      const fb = box.querySelector(".fb");
      fb.textContent = (ok ? "Yes. " : "Not quite. ") + w[2];
      fb.classList.add("show");
      cogDone++; if (ok) cogRight++;
      $("cogscore").textContent = cogDone === WORDS.length ? `${cogRight} of ${WORDS.length}. Share the false friends with your class: students love them.` : "";
    }));
  });

  // ---------- Sentence frames by function and level ----------
  const FRAMES = {
    describe: ["Describe", [
      ["It is ___.", "It has ___.", "I see ___."],
      ["It is ___ and ___.", "It has ___, which ___.", "It looks like ___ because ___."],
      ["The most noticeable feature is ___.", "It is characterized by ___.", "Compared to most ___, it is unusually ___."]]],
    compare: ["Compare", [
      ["___ is big. ___ is small.", "They are the same.", "They are different."],
      ["___ is ___er than ___.", "Both ___ and ___ have ___.", "___ has ___, but ___ has ___."],
      ["Whereas ___, ___.", "Similarly, ___.", "The main difference between ___ and ___ is ___."]]],
    cause: ["Explain cause and effect", [
      ["___ because ___.", "___ made ___ happen."],
      ["___ happened because ___.", "When ___, then ___.", "If ___, then ___."],
      ["As a result of ___, ___.", "___ led to ___, which caused ___.", "This is likely due to ___."]]],
    opinion: ["Give an opinion", [
      ["I like ___.", "I think ___.", "Yes. / No, because ___."],
      ["I think ___ because ___.", "In my opinion, ___.", "I prefer ___ because ___."],
      ["I would argue that ___, since ___.", "The strongest reason is ___.", "Although some people think ___, I believe ___."]]],
    agree: ["Agree or disagree", [
      ["I agree.", "I don't agree.", "Me too."],
      ["I agree with ___ because ___.", "I don't agree because ___.", "I think the same as ___."],
      ["I partly agree with ___, but ___.", "Building on what ___ said, ___.", "I see it differently, because ___."]]],
    sequence: ["Put events in order", [
      ["First, ___. Then, ___.", "Next, ___."],
      ["First, ___. After that, ___. Finally, ___.", "Before ___, ___."],
      ["Initially, ___. Subsequently, ___. Eventually, ___.", "Meanwhile, ___."]]],
    predict: ["Predict", [
      ["I think ___ will ___.", "Maybe ___."],
      ["I predict that ___ because ___.", "If ___, then ___ will happen."],
      ["Based on ___, it is likely that ___.", "One possible outcome is ___, because ___."]]]
  };
  const FLEVELS = [["0", "Levels 1–2"], ["1", "Levels 3–4"], ["2", "Levels 5–6"]];
  let fn = "describe", fl = "0";
  const showFrames = () => {
    const [label, lv] = FRAMES[fn];
    $("frameout").innerHTML = `<strong>${esc(label)} · ${esc(FLEVELS[+fl][1])}</strong><ul style="margin:6px 0 0">${lv[+fl].map((f) => `<li>${esc(f)}</li>`).join("")}</ul>`;
  };
  tabsOf($("fntabs"), Object.entries(FRAMES).map(([k, v]) => [k, v[0]]), fn, (k) => { fn = k; showFrames(); });
  tabsOf($("fnlevels"), FLEVELS, fl, (k) => { fl = k; showFrames(); });
  showFrames();

  // ---------- Teaching and learning cycle (Gibbons) ----------
  const CYCLE = [
    ["Build the field", "Students learn about the topic through talk, reading, objects, visits and pictures, until they have something to write about. <em>Before a report on the lagoon: a visit, photos, talk about what lives there.</em>"],
    ["Model and deconstruct", "Show a model text of the genre. Look at how it is built together: its parts, its linking words, its typical sentences. <em>\"What does the first paragraph do? Which words show the order?\"</em>"],
    ["Joint construction", "Write a text together on the board. Students suggest, you guide and shape. <em>\"How could we start? Is there a better word than 'good'?\"</em>"],
    ["Independent writing", "Students write their own text, with the model, the joint text, frames and the word wall available. Support comes away step by step."]
  ];
  $("cycle").innerHTML = CYCLE.map((r, i) => `<button class="rung" aria-expanded="false" type="button"><span class="n">${i + 1}</span><span><b>${esc(r[0])}</b><span class="d">${r[1]}</span></span></button>`).join("");
  $("cycle").querySelectorAll(".rung").forEach((b) => b.addEventListener("click", () => b.setAttribute("aria-expanded", b.getAttribute("aria-expanded") === "true" ? "false" : "true")));

  // ---------- Language objective builder ----------
  const FN = [
    ["describe", "describe"], ["explain", "explain"], ["compare", "compare"], ["sequence", "retell in order"],
    ["argue", "give and justify an opinion about"], ["predict", "predict"], ["define", "define"], ["summarize", "summarize"]
  ];
  const SUP = [
    ["frame", "using the sentence frame on the board"], ["vocab", "using at least three words from the word wall"],
    ["seq", "using sequence words (first, next, then, finally)"], ["because", "using \"because\" and \"so\""],
    ["compare", "using \"both\", \"but\" and \"whereas\""], ["diagram", "using a labeled diagram"],
    ["partner", "to a partner"], ["write", "in a short written paragraph"]
  ];
  $("lo-fn").innerHTML = FN.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  $("lo-sup").innerHTML = SUP.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  const lo = () => {
    const f = FN.find((x) => x[0] === $("lo-fn").value)[1];
    const s = SUP.find((x) => x[0] === $("lo-sup").value)[1];
    const c = $("lo-content").value.trim() || "the topic";
    $("lo-out").innerHTML = `<b>Students will</b> ${esc(f)} ${esc(c)} ${esc(s)}.<br><span class="small">Student version: "Today I can ${esc(f)} ${esc(c)} ${esc(s.replace("to a partner", "to my partner"))}."</span>`;
  };
  ["lo-fn", "lo-sup", "lo-content"].forEach((id) => $(id).addEventListener("input", lo));
  lo();

  // ---------- Questions with feedback ----------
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
    { t: "PreK", q: "A new child has said nothing in English for three weeks, but follows the routines and watches closely.", o: ["Ask her to speak in front of the class so she gets used to it", "Accept pointing and gestures, keep talking to her warmly, and pair her with a friendly classmate", "Tell the family she may have a learning difficulty"], a: 1, why: "This sounds like the silent period, a normal stage. She is listening and learning. Keep the input rich and the pressure low." },
    { t: "Kindergarten", q: "During circle time, a child answers your question in French.", o: ["Say \"In English, please\" and move on to another child", "Accept the idea, say it back in English, and invite them to repeat a word or two", "Ignore the answer"], a: 1, why: "The child understood and answered: celebrate that. Give the English model (\"Yes! The cat is sleeping\") and invite a small step." },
    { t: "Grade 1", q: "You give a three-step instruction and half the class starts doing something different.", o: ["Repeat the instruction louder", "Show the steps with numbers and pictures on the board, model the first step, and ask a student to say it back", "Punish the students who didn't listen"], a: 1, why: "It was a comprehension problem, not a behavior problem. Say it, show it, write it, check it." },
    { t: "Grade 2", q: "A student chats easily in English at break but her science writing is very weak.", o: ["She's fluent, so she's not trying hard enough", "She probably needs support with academic language: vocabulary, frames and a model text", "Move her to a lower group for everything"], a: 1, why: "Conversational English develops much faster than academic English (Cummins). Plan support for the language of science." },
    { t: "Grade 3", q: "Only the same three students answer your questions in every lesson.", o: ["Call on the quiet students without warning", "Use wait time, then think-pair-share with a sentence frame, then call on pairs", "Accept it: some students are just quiet"], a: 1, why: "Structured talk gives every student time and language to answer. Calling on a pair is less scary than calling on one student." },
    { t: "Grade 4", q: "A student writes: \"Yesterday we go to the beach and we see many crab.\"", o: ["Correct every error in red", "Respond to the content, then focus on one pattern (past tense) with a prompt: \"Yesterday… go or went?\"", "Don't correct anything, so he isn't discouraged"], a: 1, why: "Focus on one pattern, push the student to self-correct, and keep the meaning at the center. Ignoring all errors doesn't help either." },
    { t: "Grade 5", q: "Your math test has long word problems. A student new to English gets almost everything wrong, but can solve the same calculations perfectly.", o: ["Give him a low math grade: the test is the test", "Simplify the language of the problems, add pictures, or read them aloud, so the test measures math", "Let him skip math tests"], a: 1, why: "Assess the math, not the English. Then plan teaching of the language of word problems separately." },
    { t: "Grade 6", q: "Two students discuss the task in French during group work.", o: ["Forbid French in the classroom", "If they are clarifying an idea, let them, then ask them to report back in English with a frame", "Let the whole group work in French"], a: 1, why: "Using French to make sense of a hard idea is a useful tool. The final talk and work stay in English." },
    { t: "Grade 7", q: "Your students write arguments that are just lists of opinions.", o: ["Give lower grades until they improve", "Deconstruct a model argument together, then write one jointly using claim-evidence-reasoning frames", "Give them more topics to practice"], a: 1, why: "Gibbons' cycle: build the field, model and deconstruct, joint construction, then independent writing." },
    { t: "Any class", q: "A parent says: \"We will stop speaking French at home so our child learns English faster.\"", o: ["Agree, it will help", "Explain that a strong home language supports English, and suggest daily reading and talk in any language plus English songs and books", "Say it doesn't matter"], a: 1, why: "Research supports keeping the home language strong. Give practical ideas that add English without removing the home language." },
    { t: "Any class", q: "You ask \"Does everybody understand?\" and everyone nods.", o: ["Start the task: they understood", "Ask two students to explain the first step, or ask for a thumbs up or down on a true/false statement", "Repeat the explanation exactly the same way"], a: 1, why: "\"Do you understand?\" almost always gets a yes. Check with a task that shows understanding." },
    { t: "Grade 2", q: "You want to teach the word \"habitat\" in your animals unit.", o: ["Write the definition on the board and move on", "Say it, show pictures of habitats, explain it simply, have pairs use it in a frame, post it on the word wall and use it again tomorrow", "Give a vocabulary test on Friday"], a: 1, why: "Students need several meaningful meetings with a word: say, show, explain, use, post, revisit." }
  ]);

  // ---------- The 15-question check ----------
  const QUIZ = [
    { q: "Which usually takes longer to develop in a second language?", o: ["Conversational language", "Academic language", "They take the same time"], a: 1, why: "Usually about 1 to 3 years for conversation, 5 to 7 years for academic language." },
    { q: "What is the silent period?", o: ["A sign of a learning difficulty", "A normal stage when a student new to a language listens and understands more than they speak", "Time-out for students who speak French"], a: 1, why: "Allow non-verbal answers and keep the input rich." },
    { q: "According to Krashen, students acquire language mainly from…", o: ["Grammar rules", "Messages they understand, a little above their level", "Correcting every error"], a: 1, why: "Comprehensible input. Swain and Long added the importance of output and interaction." },
    { q: "A student who can read well in French…", o: ["Starts from zero in English", "Brings reading skills and knowledge that transfer to English", "Should stop reading in French"], a: 1, why: "Cummins' common underlying proficiency: knowledge transfers across languages." },
    { q: "Which question suits a student at level 2 (Emerging)?", o: ["Why do you think the plant died? Justify your answer.", "Does the plant need water or juice?", "Write a paragraph about photosynthesis."], a: 1, why: "Either/or questions let them think about the content with the English they have." },
    { q: "Which is the best way to check understanding of instructions?", o: ["\"Do you understand?\"", "Ask a student to say the steps back, or have everyone show the first step", "\"Any questions?\""], a: 1, why: "Check with something students do or say, not a yes/no question." },
    { q: "Which word is a Tier 2 word?", o: ["table", "compare", "photosynthesis"], a: 1, why: "Tier 2 words are used across subjects and are rarely taught: they have the highest value." },
    { q: "\"Actuellement\" in English means…", o: ["actually", "currently", "eventually"], a: 1, why: "A false friend. Actually means \"en fait\"." },
    { q: "After asking a question, how long should you wait before taking answers?", o: ["Less than one second", "At least three seconds", "One minute"], a: 1, why: "Rowe found longer, better answers from more students with three seconds or more." },
    { q: "What is a sentence frame for?", o: ["To test grammar", "To give the structure so students can focus on the idea", "To keep students quiet"], a: 1, why: "Frames match a language function and are removed gradually." },
    { q: "What is the third stage of Gibbons' teaching and learning cycle?", o: ["Independent writing", "Joint construction", "Building the field"], a: 1, why: "Build the field, model and deconstruct, joint construction, independent writing." },
    { q: "Which is a language objective?", o: ["Students will identify the stages of the water cycle.", "Students will explain the water cycle to a partner using first, then, finally.", "Students will enjoy the lesson."], a: 1, why: "A language objective says what language students will use to show their learning." },
    { q: "A student says \"She go to school.\" Which response is a prompt?", o: ["\"Yes, she goes to school.\"", "\"She…? Go or goes?\"", "\"Wrong.\""], a: 1, why: "Prompts push the student to self-correct. Lyster and Ranta found they lead to more self-repair than recasts." },
    { q: "In a science test, a student's answer shows the right idea in weak English. You should…", o: ["Grade the science and note the language separately", "Give a low grade because of the English", "Not grade it"], a: 0, why: "Assess the content you are testing. Track language progress separately." },
    { q: "What should we tell families about their home language?", o: ["Stop using it so English grows faster", "Keep it strong: it supports English. Read and talk every day in any language.", "It doesn't matter"], a: 1, why: "A strong home language supports learning in English, especially reading." }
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

  // ---------- Age tabs ----------
  const tabs = document.querySelectorAll("#agetabs button");
  tabs.forEach((t) => t.addEventListener("click", () => {
    tabs.forEach((x) => x.setAttribute("aria-selected", x === t ? "true" : "false"));
    document.querySelectorAll("#m9 .panel").forEach((p) => p.classList.toggle("show", p.id === t.dataset.p));
  }));

  $("printbtn").addEventListener("click", () => window.print());
});
