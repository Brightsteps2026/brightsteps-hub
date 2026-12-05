// Classroom management course (Professional development, Dec 2026).
// Kept as a separate file because the Hub's security rules block inline scripts.
document.addEventListener("DOMContentLoaded", () => {
  // Small screens: label each table cell with its column name.
  for (const c of document.querySelectorAll(".stack td:not([data-l])")) {
    let i = 0, p = c;
    while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest("table").rows[0].cells[i]?.textContent || "";
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const rungs = [
    ["The look", "Eye contact and a pause. No words, the lesson keeps going."],
    ["Move closer", "Teach from beside the student. Often enough on its own."],
    ["Name and redirect", "Say their name and the expected behavior: \"(Name), eyes on the book, thank you.\" Then move on."],
    ["A quiet word", "Crouch beside them, speak privately: what you noticed, what you need, and that you'll check back."],
    ["A choice", "\"You can work here quietly, or move to the front table. Your choice.\" Calm tone, give them a moment."],
    ["A consequence", "Linked to the behavior and in line with the school policy, for example finishing work at break with you. Never humiliating."],
    ["Repair conversation", "Later, when calm: What happened? What were you thinking? Who was affected? What can you do to make it right?"]
  ];
  const lad = document.getElementById("ladder");
  lad.innerHTML = rungs.map((r, i) => `<button class="rung" aria-expanded="false" type="button"><span class="n">${i + 1}</span><span><b>${esc(r[0])}</b><span class="d">${esc(r[1])}</span></span></button>`).join("");
  lad.querySelectorAll(".rung").forEach((b) => b.addEventListener("click", () => b.setAttribute("aria-expanded", b.getAttribute("aria-expanded") === "true" ? "false" : "true")));

  function build(el, items, onAnswer) {
    el.innerHTML = items.map((q, i) => `<div class="sc card" data-i="${i}"><p style="margin:0 0 6px;font-weight:600">${esc(q.q)}</p>${q.o.map((o, j) => `<button class="opt" type="button" data-j="${j}">${esc(o)}</button>`).join("")}<p class="fb" role="status"></p></div>`).join("");
    el.querySelectorAll(".sc").forEach((box) => {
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

  build(document.getElementById("scenarios"), [
    { q: "Grade 2: during group work, one student keeps tapping a pencil loudly while others work.", o: ["Stop the class and tell the student off in front of everyone", "Walk over and stand near his table while you keep helping another group", "Ignore it completely for the rest of the lesson"], a: 1, why: "Start low on the ladder. Moving closer usually stops it without interrupting anyone's learning." },
    { q: "Grade 6: a student refuses to start the task and says it's boring.", o: ["Argue about why the task is important", "Give a quiet choice: start with question 1 or 2, and you'll check back in 3 minutes", "Send them out of the room alone"], a: 1, why: "A private, calm choice keeps their dignity and gets them started. Never leave a student unsupervised." },
    { q: "KG: a child who is usually happy has been withdrawn all week and flinches when an adult comes near.", o: ["Note it in the class behavior log", "Speak to the DSL privately and straight away", "Wait a few more weeks to see"], a: 1, why: "This could be a wellbeing concern, not a behavior issue. It goes privately to the DSL the same day." }
  ]);

  let right = 0, answered = 0;
  const quiz = [
    { q: "What is the best first step when teaching a new routine?", o: ["Post it on the wall and expect students to read it", "Explain why, then model it yourself", "Give a consequence to the first student who gets it wrong"], a: 1, why: "Explain, Model, Practice, Reinforce. Students need to see it done." },
    { q: "Which class agreement is written the most effectively?", o: ["No shouting", "Don't be rude", "We listen when someone is speaking"], a: 2, why: "Positive wording tells students what to do." },
    { q: "Which is specific praise?", o: ["Good job!", "You checked your work before handing it in, well done.", "Excellent class"], a: 1, why: "Naming the behavior makes it more likely to happen again." },
    { q: "A student is chatting during instructions. What is a good first response?", o: ["The look, or moving closer", "A detention", "Calling home immediately"], a: 0, why: "Use the smallest response that works." },
    { q: "Where does a worry about a child's safety go?", o: ["In the general incident log", "Privately to the DSL", "In the weekly update to the family"], a: 1, why: "Safeguarding concerns go privately and straight to the DSL." }
  ];
  const sc = document.getElementById("score");
  build(document.getElementById("quiz"), quiz, (ok) => {
    answered++; if (ok) right++;
    sc.textContent = answered === quiz.length ? `You got ${right} out of ${quiz.length}. ${right >= 4 ? "Well done." : "Look back at the modules before you write your reflection."}` : "";
  });
});
