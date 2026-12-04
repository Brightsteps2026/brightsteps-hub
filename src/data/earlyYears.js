// Early-years report cards (Pre-Nursery, PreK, Kindergarten): the areas each
// report covers, in English and French. Shared by Portfolio (to tag photos)
// and TermReports (to write and print the report).

export const EY_GRADES = ["Pre-N", "PreK", "Kindergarten"];
export const isEarlyYears = (grade) => EY_GRADES.includes(grade);

// Development areas.
const AREAS_PREN = [
  { id: "psed", en: "Feeling safe and making friends", fr: "Se sentir en sécurité et se faire des amis", core: true, canEn: "I can separate calmly, feel safe and play alongside other children.", canFr: "Je me sépare calmement, je me sens en sécurité et je joue à côté des autres enfants." },
  { id: "comm", en: "Talking and listening", fr: "Parler et écouter", core: true, canEn: "I can listen, follow simple instructions and use words to share my needs.", canFr: "J'écoute, je suis des consignes simples et j'utilise des mots pour exprimer mes besoins." },
  { id: "gross", en: "Moving my body (gross motor)", fr: "Bouger mon corps (motricité globale)", core: true, canEn: "I can run, climb, jump and move my body with growing control.", canFr: "Je cours, je grimpe, je saute et je contrôle de mieux en mieux mon corps." },
  { id: "fine", en: "My hands and fingers (fine motor)", fr: "Mes mains et mes doigts (motricité fine)", core: true, canEn: "I can hold a crayon, turn pages, build with blocks and use my fingers with care.", canFr: "Je tiens un crayon, je tourne les pages, je construis avec des cubes et j'utilise mes doigts avec soin." },
  { id: "lit", en: "Early words and books", fr: "Premiers mots et livres", canEn: "I can enjoy books and songs, and join in with familiar words and rhymes.", canFr: "J'aime les livres et les chansons, et je reprends des mots et comptines familiers." },
  { id: "math", en: "Early numbers", fr: "Premiers nombres", canEn: "I can notice numbers, count a few objects and compare big and small.", canFr: "Je remarque les nombres, je compte quelques objets et je compare grand et petit." },
  { id: "world", en: "Discovering the world", fr: "Découvrir le monde", canEn: "I can explore, ask questions and show curiosity about the world around me.", canFr: "J'explore, je pose des questions et je suis curieux(se) du monde qui m'entoure." },
  { id: "create", en: "Creativity", fr: "Créativité", canEn: "I can use colors, sounds and pretend play to express my ideas.", canFr: "J'utilise les couleurs, les sons et le jeu d'imitation pour exprimer mes idées." }
];

const AREAS_PREK_KG = [
  { id: "psed", en: "Personal, social and emotional", fr: "Développement personnel, social et émotionnel", canEn: "I can follow routines, share, take turns and talk about my feelings.", canFr: "Je suis les routines, je partage, j'attends mon tour et je parle de mes émotions." },
  { id: "comm", en: "Communication and language", fr: "Communication et langage", canEn: "I can listen with attention, answer questions and speak in full sentences.", canFr: "J'écoute avec attention, je réponds aux questions et je parle en phrases complètes." },
  { id: "gross", en: "Physical development: gross motor", fr: "Développement physique : motricité globale", canEn: "I can balance, jump, throw and catch, and move safely in space.", canFr: "Je garde l'équilibre, je saute, je lance et j'attrape, et je me déplace en sécurité." },
  { id: "fine", en: "Physical development: fine motor", fr: "Développement physique : motricité fine", canEn: "I can hold a pencil correctly, cut with scissors and form letters and shapes.", canFr: "Je tiens correctement mon crayon, je découpe aux ciseaux et je trace lettres et formes." },
  { id: "lit", en: "Early literacy", fr: "Premiers apprentissages en lecture et écriture", canEn: "I can recognize letters and sounds, enjoy stories and begin to read and write.", canFr: "Je reconnais les lettres et les sons, j'aime les histoires et je commence à lire et à écrire." },
  { id: "math", en: "Early math", fr: "Premiers apprentissages en mathématiques", canEn: "I can count, recognize numbers, sort and describe shapes and patterns.", canFr: "Je compte, je reconnais les nombres, je trie et je décris formes et suites." },
  { id: "world", en: "Understanding the world", fr: "Comprendre le monde", canEn: "I can investigate, ask questions and share what I find out.", canFr: "J'enquête, je pose des questions et je partage ce que je découvre." },
  { id: "create", en: "Creative expression", fr: "Expression créative", canEn: "I can make art, music and role play to share my ideas.", canFr: "Je crée par l'art, la musique et le jeu de rôle pour partager mes idées." }
];

// Enrichment (Pre-Nursery) and specialist subjects (PreK, Kindergarten).
// `subject` is the Gradebook subject whose written comment fills it in.
const ENRICH_PREN = [
  { id: "music", subject: "Music", en: "Music and Movement", fr: "Éveil musical" },
  { id: "pe", subject: "Physical Education", en: "Movement and Physical Play", fr: "Éveil corporel" },
  { id: "art", subject: "Art", en: "Creative Art", fr: "Éveil artistique" },
  { id: "swim", subject: "Swimming", en: "Water Confidence", fr: "Aisance aquatique" }
];

const SPECIALS_PREK_KG = [
  { id: "french", subject: "French", en: "French", fr: "Français" },
  { id: "music", subject: "Music", en: "Music", fr: "Musique" },
  { id: "art", subject: "Art", en: "Art", fr: "Arts plastiques" },
  { id: "pe", subject: "Physical Education", en: "Physical Education", fr: "Éducation physique" },
  { id: "swim", subject: "Swimming", en: "Swimming", fr: "Natation" }
  // Technology removed from report cards for now (Myri, 4 Dec 2026):
  // { id: "tech", subject: "Technology", en: "Technology", fr: "Technologie" }
];

// Pre-Nursery only.
export const PLAY_WAYS = [
  { id: "explore", en: "Exploring", fr: "Explorer" },
  { id: "persist", en: "Keeping going", fr: "Persévérer" },
  { id: "ideas", en: "Having ideas", fr: "Avoir des idées" }
];
export const CARE = [
  { id: "eating", en: "Eating", fr: "Repas" },
  { id: "rest", en: "Rest", fr: "Repos" },
  { id: "toilet", en: "Toileting", fr: "Propreté" },
  { id: "dressing", en: "Dressing", fr: "S'habiller" }
];

// PreK and Kindergarten levels (Pre-Nursery has none).
export const EY_LEVELS = [
  { id: "beginning", en: "Beginning", fr: "Débute" },
  { id: "growing", en: "Growing", fr: "En progrès" },
  { id: "secure", en: "Secure", fr: "Acquis" }
];

export const MAX_AREA_PHOTOS = 2;

// Short report (Myri, 2 Dec 2026): Term 1 of 2026-2027 only. Teachers click a
// level for each area and subject (Pre-N too) and write one short note with the
// AI starter draft. No photos, no paragraph per area. Later terms: full report.
export function eyShortFormat(schoolYear, term) {
  return schoolYear === "2026-2027" && Number(term) === 1;
}

export function eyAreas(grade) {
  return grade === "Pre-N" ? AREAS_PREN : AREAS_PREK_KG;
}
export function eyEnrichment(grade) {
  return grade === "Pre-N" ? ENRICH_PREN : SPECIALS_PREK_KG;
}

// Everything a portfolio photo can be tagged with, for one grade.
export function eyPhotoTags(grade) {
  if (!isEarlyYears(grade)) return [];
  return [...eyAreas(grade), ...eyEnrichment(grade)].map((a) => ({ id: a.id, label: a.en }));
}

// What an observation can be about, for one grade (areas, then enrichment or
// specialist subjects; Pre-Nursery also has care and routines).
export function eyObservationAreas(grade) {
  if (!isEarlyYears(grade)) return [];
  return [
    ...eyAreas(grade),
    ...(grade === "Pre-N" ? [{ id: "care", en: "Care and routines", fr: "Soins et routines" }] : []),
    ...eyEnrichment(grade)
  ];
}

// Portfolio "focus area" that best matches each observation area.
export const EY_TO_PORTFOLIO_TAG = {
  psed: "Social Emotional", comm: "Literacy", gross: "Physical", fine: "Physical", lit: "Literacy",
  math: "Numeracy", world: "Inquiry", create: "Creative Arts", care: "Social Emotional",
  music: "Creative Arts", art: "Creative Arts", pe: "Physical", swim: "Physical", french: "Literacy", tech: "Inquiry"
};
