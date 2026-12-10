// BrightSteps Hub: suggest-comment
// Writes a starter draft for a report card comment in the Gradebook
// ("Suggest a starter draft"), a weekly update, or a Portfolio entry. The teacher always reads and edits the draft:
// nothing is saved until they leave the box.
//
// Privacy: the Hub sends only the term results (levels, letters, skill ratings).
// No name, surname or ID is sent: the child is called STUDENT here and the Hub
// puts the first name back in afterwards.
//
// Unit planning ("unit"): drafts one stage of a unit plan from the unit's title,
// grades and what the teacher has already written. No student data is sent.
// Unit rubric ("rubric"): a rubric from the summative task and success criteria.
//
// Deploy in Supabase > Edge Functions with the name suggest-comment.
// Keep "Verify JWT" ON. Uses the ANTHROPIC_API_KEY secret (the same one as the
// older report comment function).

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

const EARLY = ["Pre-N", "PreK", "Kindergarten", "Grade 1", "Grade 2"];

const KINDS: Record<string, string> = {
  line: "ONE or TWO sentences (max 45 words) for this subject on the report card: the specific thing STUDENT does well in this subject, and the one specific next step.",
  appreciation: "2 to 3 short sentences for this subject: a skill STUDENT has really shown, something STUDENT enjoys or engages with if the facts show it, and one specific thing to work on next.",
  general: "3 to 4 sentences for the homeroom teacher's general comment: how STUDENT is doing overall this term (learning and attitudes), the clearest strength, and one clear next step.",
};

// What a continuation adds when the teacher has already started the comment.
const CONTINUE: Record<string, string> = {
  line: "ONE more sentence (max 25 words)",
  appreciation: "1 or 2 more sentences",
  general: "2 or 3 more sentences",
};

async function askClaude(prompt: string, maxTokens = 700) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") || "",
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] }),
  });
  if (!res.ok) throw new Error("The AI service did not answer: " + (await res.text()).slice(0, 300));
  const out = await res.json();
  return (out?.content || []).map((c: { text?: string }) => c.text || "").join("").trim();
}

// 10 Dec 2026 (Myri): no dashes in drafts. Em/en dashes and spaced hyphens
// become commas; hyphenated words (well-organized) become two words.
// In French, hyphens inside words are kept (peut-être, c'est-à-dire): only dashes go.
function noDashes(t: unknown, french = false) {
  let x = String(t || "")
    .replace(/\s*[\u2014\u2013]\s*/g, ", ")
    .replace(/\s+-\s+/g, ", ");
  if (!french) x = x.replace(/([A-Za-z])-(?=[A-Za-z])/g, "$1 ");
  return x
    .replace(/,\s*,/g, ",")
    .replace(/,\s*([.!?])/g, "$1")
    .replace(/ {2,}/g, " ")
    .trim();
}
const NO_DASH_RULE = "Do not use any dashes or hyphens at all: no em dashes, no en dashes, no hyphenated words (write 'well organized', 'problem solving', or rephrase).";

function parseJson(text: string) {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("The AI answer could not be read. Please try again.");
  return JSON.parse(text.slice(a, b + 1));
}

// Weekly child update: a short note in English and French ("weekly"), or a French
// translation of a few short texts ("translate"). The child is STUDENT, never named.
async function weekly(kind: string, body: Record<string, unknown>) {
  try {
    if (kind === "translate") {
      const fields = (body.fields || {}) as Record<string, string>;
      const clean: Record<string, string> = {};
      Object.entries(fields).forEach(([k, v]) => { if (typeof v === "string" && v.trim()) clean[k] = v.slice(0, 1500); });
      if (!Object.keys(clean).length) return { fr: {} };
      const text = await askClaude([
        "Translate these short texts from a school's weekly update for parents into natural French as used in Côte d'Ivoire.",
        "Keep names, the word STUDENT, dates and numbers unchanged. Keep subject names such as Math as Mathématiques and English Language Arts as Anglais. Avoid gendered adjectives for STUDENT (rephrase instead).",
        "Reply with JSON only, with the same keys: " + JSON.stringify(clean),
      ].join("\n"), 1200);
      const fr = parseJson(text) as Record<string, unknown>;
      Object.keys(fr).forEach((k) => { fr[k] = noDashes(fr[k], true); });
      return { fr };
    }
    const grade = String(body.grade || "");
    const prompt = [
      `You are helping a teacher at BrightSteps International School (Côte d'Ivoire) write this week's short update for the family of a child in ${grade}. The school uses inquiry-based learning.`,
      EARLY.includes(grade)
        ? "This is an early years class: simple, warm, everyday words for parents of a young child."
        : "Older pupil: you may mention study habits and responsibility.",
      "Write 3 to 4 sentences that could only be about THIS child. Build the note around the teacher's own observation: open with it, in specific terms. Then say how STUDENT is doing in Math and English Language Arts on this week's topics, using the levels and the recent gradebook results to understand where STUDENT really stands. End with ONE specific next step tied to the actual topic and STUDENT's results (what exactly to practice, and how the family can help at home in a few minutes), not a general wish such as 'keep up the good work' or 'continue to practice'.",
      "'Needs support', 'Practicing', 'Emerging', 'still developing' or 'Sometimes' must be written as a clear, encouraging next step, never as a problem.",
      "Never mention attendance, days at school, being present, punctuality or absences in any way.",
      "Avoid stock phrases that would fit any child (for example 'had a great week', 'worked hard', 'is a pleasure to have in class').",
      "Rules: American English spelling; call the child STUDENT and do not use he/she/him/her; use ONLY the facts below and never invent events, numbers or grades; do not quote marks, letters, percentages or level names; no greeting or sign-off.",
      NO_DASH_RULE,
      "Also give the same note in natural French as used in Côte d'Ivoire (keep STUDENT; avoid gendered adjectives for STUDENT; no dashes, but keep normal French hyphenated words such as peut-être).",
      "",
      "This week:",
      String(body.facts || "").slice(0, 2500),
      body.current ? `\nThe teacher's own wording so far (keep their ideas): ${String(body.current).slice(0, 800)}` : "",
      "",
      'Reply with JSON only: {"en": "...", "fr": "..."}',
    ].join("\n");
    const out = parseJson(await askClaude(prompt));
    return { en: noDashes(out.en), fr: noDashes(out.fr, true) };
  } catch (e) {
    return { error: String((e as Error)?.message || e) };
  }
}

// Portfolio entry: turns the teacher's quick notes about one learning moment
// into a short, warm note for the family. Only the teacher's notes, the grade
// and the focus area are sent; the child is STUDENT, never named.
async function portfolio(body: Record<string, unknown>) {
  try {
    const grade = String(body.grade || "");
    const notes = String(body.current || "").slice(0, 1200).trim();
    if (!notes) return { error: "Write a few words about what happened first." };
    const prompt = [
      `You are helping a teacher at BrightSteps International School (Côte d'Ivoire) write a portfolio entry about one learning moment for a child in ${grade}. Families read these entries on the school portal. The school uses inquiry-based learning.`,
      body.tag ? `Focus area: ${String(body.tag).slice(0, 60)}.` : "",
      EARLY.includes(grade)
        ? "This is an early years class: simple, warm, everyday words for parents of a young child."
        : "Older pupil: you may mention thinking, effort and independence where the notes show it.",
      "Write 2 to 3 sentences: what STUDENT did, what it shows about their learning, and, if it fits naturally, a small idea the family could try at home.",
      "Rules: American English spelling; call the child STUDENT and do not use he/she/him/her (write STUDENT again or rephrase); use ONLY what the teacher's notes say and never invent details, materials, words spoken or results; no grades or percentages; no greeting or sign-off.",
      "",
      NO_DASH_RULE,
      `The teacher's notes: ${notes}`,
      "",
      "Reply with the entry text only.",
    ].filter((x) => x !== "").join("\n");
    return { draft: noDashes(await askClaude(prompt, 400)) };
  } catch (e) {
    return { error: String((e as Error)?.message || e) };
  }
}


// Unit planner: drafts ONE stage of a unit from what the teacher has written so far.
// Only unit content is sent (title, grades, concepts, the teacher's own text); no
// student names or results. The Hub shows the draft for the teacher to accept,
// change or ignore, field by field. Nothing is saved by this function.
const PYP_CONCEPTS = ["Form", "Function", "Causation", "Change", "Connection", "Perspective", "Responsibility"];
const MIDDLE_CONCEPTS = ["Aesthetics", "Change", "Communication", "Communities", "Connections", "Creativity", "Culture", "Development", "Form", "Global interactions", "Identity", "Logic", "Perspective", "Relationships", "Systems", "Time, place and space"];
const CONTEXTS = ["Identities and relationships", "Orientation in space and time", "Personal and cultural expression", "Scientific and technical innovation", "Globalization and sustainability", "Fairness and development"];
const THEMES = ["Who We Are", "Where We Are in Place and Time", "How We Express Ourselves", "How the World Works", "How We Organize Ourselves", "Sharing the Planet"];
const MIDDLE = ["Grade 6", "Grade 7", "Grade 8"];

const STAGE_FIELDS: Record<string, Record<string, string>> = {
  primary0: {
    theme: `one of: ${THEMES.join(" | ")} (only if the teacher has not chosen one)`,
    centralIdea: "one sentence, a conceptual understanding students should leave with (not a fact, not a question, no 'students will')",
    keyConceptList: `array of 2 or 3 from: ${PYP_CONCEPTS.join(", ")}`,
    relatedConcepts: "comma-separated, 3 to 5",
    keyVocabulary: "comma-separated, 8 to 15 words suited to the age",
    linesOfInquiry: "3 lines, one per line, each a short noun phrase (e.g. 'How markets work')",
    teacherQuestions: "5 to 7 open questions, one per line, mixing what / how / why / what if",
  },
  middle0: {
    globalContext: `one of: ${CONTEXTS.join(" | ")} (only if the teacher has not chosen one)`,
    exploration: "a short phrase narrowing the global context",
    middleKeyConcept: `exactly one of: ${MIDDLE_CONCEPTS.join(", ")}`,
    relatedConcepts: "comma-separated, 2 to 3, suited to the subject",
    statementOfInquiry: "one sentence that joins the key concept, related concepts and global context; transferable beyond this unit",
    factualQuestions: "3 questions, one per line",
    conceptualQuestions: "3 questions, one per line",
    debatableQuestions: "2 questions, one per line, genuinely arguable",
    keyVocabulary: "comma-separated, 8 to 15 words",
  },
  any1: {
    assessmentSummative: "3 to 5 sentences: a real task with an audience or purpose, what students produce, how long, and how it is checked. Doable with low-cost local materials.",
    successCriteria: "array of 4 to 6 'I can…' statements in student language, each observable",
    standardCodes: "array of the codes (exact, from the list given) that this unit really teaches and assesses; 2 to 6; empty array if no list is given",
    atlSkills: "1 or 2 approaches to learning skills (e.g. Communication: presenting to an audience), with how they will be taught",
    selFocus: "one SEL focus and how it shows up in this unit",
    lifeSkillsFocus: "one practical life skill linked to the unit",
  },
  any2: {
    tuningIn: "a concrete provocation for the first lesson and how prior knowledge is gathered (3 to 5 sentences)",
    findingOut: "3 to 5 concrete activities, one per line, each with what students do and with what",
    sortingOut: "3 to 4 activities to make sense of the information, one per line",
    goingFurther: "2 to 3 ways to deepen or test ideas, one per line",
    takingAction: "2 to 3 realistic actions students might choose, in school or in the local community, one per line",
    assessmentFormative: "3 to 4 quick checks during the unit (exit tickets, conferences, observations), one per line, each with when",
    differentiation: "for students who need support, and for students ready for more: 2 to 3 specific moves each",
    languageSupport: "support for students still learning English (sentence frames, visuals, word walls, partner talk) and 1 or 2 natural French connections",
    resources: "a short list of materials and texts, one per line; prefer free, low-cost or locally available",
  },
};

function cleanText(v: unknown, max = 2000) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

async function unitDraft(body: Record<string, unknown>) {
  try {
    const u = (body.unit || {}) as Record<string, unknown>;
    const stage = Number(body.stage);
    const grades = (Array.isArray(u.grades) ? u.grades : []).map(String).slice(0, 11);
    const title = cleanText(u.title, 200);
    if (!title || !grades.length) return { error: "Give the unit a title and choose its grades first (Stage 1)." };
    const middle = grades.every((g) => MIDDLE.includes(g));
    const key = stage === 0 ? (middle ? "middle0" : "primary0") : stage === 1 ? "any1" : stage === 2 ? "any2" : "";
    if (!key) return { error: "Suggestions are available for stages 1 to 3." };
    const fields = { ...STAGE_FIELDS[key] };
    const standards = (Array.isArray(body.standards) ? body.standards : []).slice(0, 220)
      .map((s: Record<string, unknown>) => `${cleanText(s.code, 40)}: ${cleanText(s.description, 160)}`).filter((x: string) => !x.startsWith(":"));
    if (key === "any1" && !standards.length) delete fields.standardCodes;

    // What the teacher already has, so the draft builds on it rather than replacing it.
    const known = ["subjects", "theme", "centralIdea", "keyConceptList", "relatedConcepts", "linesOfInquiry", "teacherQuestions",
      "globalContext", "exploration", "middleKeyConcept", "statementOfInquiry", "factualQuestions", "conceptualQuestions",
      "debatableQuestions", "keyVocabulary", "assessmentSummative", "successCriteria", "atlSkills", "selFocus", "lifeSkillsFocus",
      "tuningIn", "findingOut", "sortingOut", "goingFurther", "takingAction", "assessmentFormative", "differentiation", "languageSupport", "resources",
      "startDate", "endDate"]
      .map((k) => {
        const v = u[k];
        const t = Array.isArray(v) ? v.map(String).filter((x) => x.trim()).join("; ") : cleanText(v, 1200);
        return t ? `${k}: ${t}` : "";
      }).filter(Boolean).join("\n");
    const others = (Array.isArray(body.otherUnits) ? body.otherUnits : []).slice(0, 30).map((x) => cleanText(x, 140)).filter(Boolean);
    const early = grades.every((g) => ["Pre-N", "PreK", "Kindergarten"].includes(g));

    const prompt = [
      `You are an experienced curriculum coordinator helping a teacher at BrightSteps International School in Grand-Bassam, Côte d'Ivoire, plan a unit for ${grades.join(", ")}.`,
      "The school teaches in English with inquiry-based learning and Common Core standards; French is taught as a second language. Many students are still learning English. Classes are small. Resources are modest: prefer activities that need little more than paper, local materials, the school grounds and the local community (market, beach, lagoon, families, local businesses).",
      early ? "These are very young children (ages 2 to 5): learning through play, stories, songs, movement and hands-on exploration; short activities; no worksheets-heavy plans." : middle ? "These are middle school students (ages 11 to 14)." : "These are primary students.",
      `Unit title: ${title}`,
      known ? `What the teacher has planned so far (build on it, stay consistent with it, do not contradict it):\n${known}` : "",
      others.length ? `Other units already planned for these grades (avoid repeating them):\n- ${others.join("\n- ")}` : "",
      cleanText(body.note, 600) ? `The teacher's request: ${cleanText(body.note, 600)}` : "",
      standards.length ? `Standards available for these grades (code: description):\n${standards.join("\n")}` : "",
      "",
      `Draft these fields for Stage ${stage + 1}:`,
      ...Object.entries(fields).map(([k, d]) => `- ${k}: ${d}`),
      "",
      "Rules: practical and specific to this unit and this school, not generic; American English spelling; say 'students', never 'learners'; never mention the IB, PYP, MYP or any accreditation; no emojis; plain text inside each field (lines separated by \\n, no markdown bullets or numbering).",
      "Reply with JSON only, using exactly the field names above as keys.",
    ].filter((x) => x !== "").join("\n");

    const out = parseJson(await askClaude(prompt, 2500));
    const result: Record<string, unknown> = {};
    for (const k of Object.keys(fields)) {
      const v = out[k];
      if (k === "keyConceptList") {
        const list = (Array.isArray(v) ? v : []).map(String).filter((x) => PYP_CONCEPTS.includes(x)).slice(0, 3);
        if (list.length) result[k] = list;
      } else if (k === "middleKeyConcept") {
        if (MIDDLE_CONCEPTS.includes(String(v))) result[k] = String(v);
      } else if (k === "theme") {
        if (THEMES.includes(String(v))) result[k] = String(v);
      } else if (k === "globalContext") {
        if (CONTEXTS.includes(String(v))) result[k] = String(v);
      } else if (k === "successCriteria" || k === "standardCodes") {
        const list = (Array.isArray(v) ? v : []).map((x) => cleanText(x, 300)).filter(Boolean).slice(0, 8);
        if (list.length) result[k] = list;
      } else {
        const t = Array.isArray(v) ? v.map(String).join("\n") : cleanText(v, 3000);
        if (t) result[k] = t.replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "");
      }
    }
    if (!Object.keys(result).length) return { error: "The AI did not return a usable draft. Please try again." };
    return { fields: result };
  } catch (e) {
    return { error: String((e as Error)?.message || e) };
  }
}

// Unit rubric: turns the unit's summative task and success criteria into a rubric with
// one row per criterion and one short descriptor per level. No student data is sent.
async function unitRubric(body: Record<string, unknown>) {
  try {
    const u = (body.unit || {}) as Record<string, unknown>;
    const grades = (Array.isArray(u.grades) ? u.grades : []).map(String).slice(0, 11);
    const title = cleanText(u.title, 200);
    const task = cleanText(u.assessmentSummative, 2000);
    const criteria = (Array.isArray(u.successCriteria) ? u.successCriteria : []).map((x) => cleanText(x, 300)).filter(Boolean).slice(0, 8);
    const levels = (Array.isArray(body.levels) ? body.levels : []).map((x) => cleanText(x, 30)).filter(Boolean).slice(0, 6);
    if (!title || !grades.length) return { error: "Give the unit a title and choose its grades first (Stage 1)." };
    if (!task && !criteria.length) return { error: "Write the summative task or at least one success criterion first." };
    if (levels.length < 2) return { error: "No levels to use." };
    const early = grades.every((g) => ["Pre-N", "PreK", "Kindergarten"].includes(g));
    const standards = (Array.isArray(body.standards) ? body.standards : []).slice(0, 12)
      .map((s: Record<string, unknown>) => `${cleanText(s.code, 40)}: ${cleanText(s.description, 200)}`);
    const prompt = [
      `You are an experienced teacher at BrightSteps International School (Côte d'Ivoire, English-language, inquiry-based) writing an assessment rubric for a unit for ${grades.join(", ")}.`,
      early ? "Very young children: the rubric describes what an adult observes during play and activities, in plain words." : "Many students are still learning English: descriptors assess the learning, not the quality of English, unless the criterion is about language.",
      `Unit: ${title}`,
      task ? `Summative task: ${task}` : "",
      criteria.length ? `Success criteria (one rubric row each, keep their meaning):\n- ${criteria.join("\n- ")}` : "Write 4 success criteria as 'I can…' statements first, then one row for each.",
      standards.length ? `Standards addressed:\n${standards.join("\n")}` : "",
      `Levels, from lowest to highest: ${levels.join(", ")}.`,
      `For each row write one descriptor per level (max 25 words each): observable, specific to this task, each level clearly different from the next, written positively (what the student DOES, even at the lowest level; no "fails to", no "does not"). The level "${levels[levels.length - 2]}" is the expected standard for the grade.`,
      "Rules: American English spelling; 'students', never 'learners'; never mention the IB; no emojis.",
      `Reply with JSON only: {"rows": [{"criterion": "I can…", "descriptors": [${levels.map((l) => `"${l} descriptor"`).join(", ")}]}]}`,
    ].filter((x) => x !== "").join("\n");
    const out = parseJson(await askClaude(prompt, 2500));
    const rows = (Array.isArray(out.rows) ? out.rows : []).slice(0, 8).map((r: Record<string, unknown>) => ({
      criterion: cleanText(r.criterion, 300),
      descriptors: (Array.isArray(r.descriptors) ? r.descriptors : []).map((d) => cleanText(d, 400)).slice(0, levels.length),
    })).filter((r: { criterion: string; descriptors: string[] }) => r.criterion && r.descriptors.length === levels.length);
    if (!rows.length) return { error: "The AI did not return a usable rubric. Please try again." };
    return { rubric: { levels, rows } };
  } catch (e) {
    return { error: String((e as Error)?.message || e) };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: who } = await supabase.auth.getUser(token);
    if (!who?.user) return json({ error: "Not signed in" }, 401);
    const { data: me } = await supabase.from("profiles").select("role").eq("id", who.user.id).single();
    if (!["admin", "teacher", "learning_assistant"].includes(me?.role)) return json({ error: "Only staff can use this" }, 403);

    const body = await req.json();
    const { kind, grade, term, subject, facts, current } = body;
    if (kind === "weekly" || kind === "translate") return json(await weekly(kind, body));
    if (kind === "portfolio") return json(await portfolio(body));
    if (kind === "unit") {
      if (!["admin", "teacher"].includes(me?.role)) return json({ error: "Only teachers can use this" }, 403);
      return json(await unitDraft(body));
    }
    if (kind === "rubric") {
      if (!["admin", "teacher"].includes(me?.role)) return json({ error: "Only teachers can use this" }, 403);
      return json(await unitRubric(body));
    }
    if (!KINDS[kind]) return json({ error: "Unknown comment type" }, 400);

    // 10 Dec 2026 (Myri): drafts were generic and repeated the same phrases. Now:
    // the teacher's own opening is kept word for word and continued; the draft must
    // match the child's real level and name real topics from this term.
    const started = String(current || "").trim();
    const keep = body.continueFrom && started.length > 0;
    const prompt = [
      `You are an experienced teacher at BrightSteps International School (Côte d'Ivoire) helping a colleague write a Term ${term} report card comment for one child in ${grade}. Parents will read it.`,
      `The school uses inquiry-based learning. Early years levels: Emerging, Developing, Meeting, Exceeding. Skills are rated Rarely, Sometimes, Usually, Consistently.`,
      subject ? `Subject: ${subject}.` : "",
      EARLY.includes(grade)
        ? `This is an early years class (${grade}): simple, warm, everyday words for parents of a young child; next steps as gentle encouragement.`
        : `This is an upper primary / middle school student: you may mention study habits, thinking and responsibility where the facts show it.`,
      "",
      "BEFORE WRITING, study the facts and decide: (1) how well STUDENT is really doing overall (excellent, strong, uneven, or struggling), (2) the specific topic or skill where STUDENT did best, (3) the specific topic or skill that needs work, taken from the lowest results, the weakest skills checked, the trend and the teacher's notes.",
      "The comment must match that real level. Do not praise a struggling student as 'strong' or make a top student sound average. A student who is struggling gets an honest, kind, concrete next step; a top student gets a real stretch goal, not 'keep it up'.",
      "Name at least one real topic or skill from this term's assessments or skills checked (in everyday words, e.g. 'adding fractions', 'the verb être', 'finding the main idea'). The next step must say exactly what to practice and how (one concrete action).",
      "It must be impossible to swap this comment with another child's. Write like a teacher who knows this child, not a template.",
      "Never use these stock phrases or anything like them: 'solid grounding', 'to build on', 'demonstrates real strength', 'is building confidence', 'continues to grow', 'a pleasure to have in class', 'works hard', 'keep up the good work', 'will help STUDENT reach the next level', 'going forward', 'focus going forward'. Do not begin with 'STUDENT demonstrates', 'STUDENT has shown' or 'To build on'.",
      keep
        ? `THE TEACHER HAS ALREADY STARTED THIS COMMENT. Their words: "${started.slice(0, 800)}". Do NOT repeat, rephrase or contradict them. Write ONLY the continuation: ${CONTINUE[kind]} that follow naturally from their words, in the same voice and tone, adding what they have not said yet (usually the specific strength or the concrete next step).`
        : `Write ${KINDS[kind]}`,
      !keep && started ? `The teacher's notes (use their ideas): ${started.slice(0, 800)}` : "",
      `Rules: American English spelling; say 'students', never 'learners'; call the child STUDENT and never use he/she/him/her (write STUDENT again or rephrase); use ONLY the facts below and never invent activities, events, numbers or results; do not quote grades, percentages, letters or level names; never mention attendance; no greeting, no sign-off.`,
      NO_DASH_RULE,
      ``,
      `Facts about STUDENT this term:`,
      String(facts || "No results recorded yet.").slice(0, 5000),
      ``,
      keep ? `Reply with the continuation only.` : `Reply with the comment text only.`,
    ].filter((x) => x !== "").join("\n");

    let text = await askClaude(prompt, 500);
    text = noDashes(text.replace(/^["“]|["”]$/g, "").trim());
    if (keep) {
      // Keep the teacher's words exactly, then the continuation.
      const sep = /[.!?]$/.test(started) ? " " : ". ";
      text = started + sep + text;
    }
    return json({ draft: text });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
