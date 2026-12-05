import { useEffect, useState } from "react";
import { Check, UploadCloud, ArrowLeft, ArrowRight } from "lucide-react";
import { useSchoolLogo } from "./lib/schoolLogo";
import "@fontsource/cormorant-garamond/latin-500.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import { supabase } from "./lib/supabaseClient";
import { uploadAttachment } from "./lib/attachments";
import { COUNTRIES, countryLabel, countriesSorted } from "./data/countries";

// Public admissions page (no login): hub.bischoolci.org/apply
// 2 Dec 2026: restyled to match the 2027–2028 printed Registration Form
// (white page, Cormorant Garamond titles, Inter text, numbered sections, underline fields, square boxes).
// Step by step: Student · Parents · Documents · Review. One language at a time (EN/FR switch).
// ?lang=fr|en sets the language, ?visit=1 opens on visit booking, ?offer=<token> shows an offer.

const GRADES = ["Pre-N", "PreK", "Kindergarten", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8"];
const GRADE_LABEL = {
  en: { "Pre-N": "Pre Nursery", PreK: "Pre Kindergarten" },
  fr: { "Pre-N": "Pre Nursery (petite section)", PreK: "Pre Kindergarten (moyenne section)", Kindergarten: "Kindergarten (grande section)" }
};
const SOURCES = {
  en: ["Friend or family", "Facebook / Instagram", "Our website", "Google", "School sign", "Real estate partner", "Event", "Other"],
  fr: ["Ami ou famille", "Facebook / Instagram", "Notre site internet", "Google", "Panneau de l'école", "Agence immobilière", "Événement", "Autre"]
};
const SOURCE_VALUES = ["Friend or family", "Facebook / Instagram", "Website", "Google", "School sign", "Real estate partner", "Event", "Other"];
const DOCS = ["birth", "report", "photo", "vaccination"];
const ADDRESS = "Mockeyville, Grand-Bassam · admissions@bischoolci.org · +225 07 10 11 01 33";

const T = {
  en: {
    admissions: (y) => `Admissions · ${y}`,
    titleApply: "Application Form", titleVisit: "School Visit", titleOffer: "Offer of a Place",
    intro: "It takes about ten minutes. You can send your child's documents from your phone.",
    introVisit: "Choose a time, and come and see the school with your child.",
    closed: "Online applications are closed for the moment. Please contact the school.",
    applyCard: ["Apply for a place", "Send your child's application and documents."],
    visitCard: ["Book a school visit", "See the campus and meet our team first."],
    stepsApply: ["The student", "Parents or guardians", "Documents", "Review"],
    stepsVisit: ["Visit time", "Your details", "Review"],
    childLead: "Tell us about your child and the class they will join.",
    familyLead: "We will use these details to contact you about the next steps.",
    first: "First name(s)", last: "Surname", dob: "Date of birth", gender: "Sex", girl: "F", boy: "M", select: "Select",
    nationality: "Nationality", nationality2: "Second nationality", siblings: "Brothers or sisters at BrightSteps", siblingsHint: "Their name and class, if any.",
    emergency: "Emergency contact", emergencyLead: "Someone other than the parents above, who we can call if we cannot reach you.",
    female: "Female", male: "Male", sexReview: "Sex", needsReview: "Health or learning", source: "Heard of us via", message2: "Message",
    grade: "Grade entering", current: "Current school", languages: "Languages spoken at home",
    needs: "Anything about your child's health or learning we should know", needsHint: "This stays confidential.",
    parent: "Parent / Guardian 1", name: "Full name", relationship: "Relationship", email: "Email", phone: "Phone / WhatsApp",
    parent2: "Parent / Guardian 2", optional: "optional", address: "Home address",
    knowYou: "Getting to know you", how: "How did you hear about BrightSteps?", referred: "Referred by a BrightSteps family", message: "Message to our Admissions team",
    docsTitle: "Documents", docsText: "A clear photo taken with your phone is fine. Missing a document? You can bring it to your visit.",
    docLabels: { birth: "Birth certificate", report: "Latest school report", photo: "Recent photo of your child", vaccination: "Vaccination record" },
    upload: "Tap to upload · PDF or photo",
    slot: "Visit time", visitHint: "A visit lasts about 45 minutes. Your child is welcome to come with you.",
    noSlots: "No visit times are open right now. Send your details and our Admissions team will call you to arrange a visit.",
    child: "The student", review: "Review", reviewLead: "Please check everything before sending. You can edit any section.", edit: "Edit",
    callYou: "We will call you to arrange a time",
    consent: "I confirm that this information is correct, and I agree that BrightSteps keeps it to process this application.",
    back: "Back", next: "Continue", send: "Submit application", sendVisit: "Book my visit", sending: "Sending…",
    required: "Please fill in the fields marked with *.", emailBad: "Please enter a valid email address.", consentNeeded: "Please tick the box to confirm.",
    doneTitle: "Thank you", doneApply: "Your application has been received.", doneVisit: "Your visit request has been received.",
    doneWait: "This class is currently full, so your child has been placed on our waiting list. We will contact you as soon as a place becomes available.",
    ref: "Your reference", emailSent: "A confirmation has been sent to your email address.",
    nextTitle: "What happens next", nextSteps: ["Our Admissions team reviews your application", "You visit the school and meet our team", "You receive your offer by email"],
    privacyLink: "Privacy Policy", website: "bischoolci.org",
    offerTitle: (c) => `A place for ${c}`, offerBody: (c, g, y) => `We are delighted to offer ${c} a place in ${g} for the ${y} school year.`,
    offerExpires: (d) => `Please reply by ${d}.`, fee: (f) => `Registration fee: ${f}.`, sign: "Type your full name to sign",
    accept: "Accept the place", decline: "Decline the offer", offerAccepted: "You have accepted the place. We will contact you about the registration fee and next steps.",
    offerDeclined: "Thank you for letting us know. We wish your family all the best.", offerGone: "This offer is no longer open. Please contact the school."
  },
  fr: {
    admissions: (y) => `Admissions · ${y}`,
    titleApply: "Demande d'admission", titleVisit: "Visite de l'école", titleOffer: "Offre de place",
    intro: "Comptez environ dix minutes. Vous pouvez envoyer les documents de votre enfant depuis votre téléphone.",
    introVisit: "Choisissez un horaire et venez découvrir l'école avec votre enfant.",
    closed: "Les inscriptions en ligne sont fermées pour le moment. Merci de contacter l'école.",
    applyCard: ["Demander une place", "Envoyez la demande et les documents de votre enfant."],
    visitCard: ["Réserver une visite", "Découvrez le campus et rencontrez notre équipe d'abord."],
    stepsApply: ["L'élève", "Parents ou tuteurs", "Documents", "Vérification"],
    stepsVisit: ["Horaire", "Vos coordonnées", "Vérification"],
    childLead: "Présentez-nous votre enfant et la classe qu'il rejoindra.",
    familyLead: "Ces informations nous permettront de vous contacter pour la suite.",
    first: "Prénom(s)", last: "Nom", dob: "Date de naissance", gender: "Sexe", girl: "F", boy: "M", select: "Choisir",
    nationality: "Nationalité", nationality2: "Seconde nationalité", siblings: "Frères ou sœurs à BrightSteps", siblingsHint: "Leur prénom et leur classe, le cas échéant.",
    emergency: "Personne à contacter en cas d'urgence", emergencyLead: "Une personne autre que les parents, que nous pourrons appeler si nous ne parvenons pas à vous joindre.",
    female: "Féminin", male: "Masculin", sexReview: "Sexe", needsReview: "Santé ou apprentissage", source: "Nous a connus par", message2: "Message",
    grade: "Classe d'entrée", current: "École actuelle", languages: "Langues parlées à la maison",
    needs: "Santé ou apprentissage : ce que nous devons savoir sur votre enfant", needsHint: "Ces informations restent confidentielles.",
    parent: "Parent / Tuteur 1", name: "Nom et prénoms", relationship: "Lien avec l'enfant", email: "E-mail", phone: "Téléphone / WhatsApp",
    parent2: "Parent / Tuteur 2", optional: "facultatif", address: "Adresse du domicile",
    knowYou: "Pour mieux vous connaître", how: "Comment avez-vous connu BrightSteps ?", referred: "Recommandés par une famille BrightSteps", message: "Message à notre équipe des admissions",
    docsTitle: "Documents", docsText: "Une photo nette prise avec votre téléphone suffit. Un document manque ? Vous pourrez l'apporter lors de votre visite.",
    docLabels: { birth: "Extrait d'acte de naissance", report: "Dernier bulletin", photo: "Photo récente de l'enfant", vaccination: "Carnet de vaccination" },
    upload: "Touchez pour ajouter · PDF ou photo",
    slot: "Horaire de la visite", visitHint: "La visite dure environ 45 minutes. Votre enfant est le bienvenu.",
    noSlots: "Aucun horaire n'est ouvert pour le moment. Envoyez vos coordonnées et notre équipe vous appellera pour organiser une visite.",
    child: "L'élève", review: "Vérification", reviewLead: "Merci de tout vérifier avant l'envoi. Vous pouvez modifier chaque partie.", edit: "Modifier",
    callYou: "Nous vous appellerons pour fixer un horaire",
    consent: "Je confirme que ces informations sont exactes et j'accepte que BrightSteps les conserve pour traiter cette demande.",
    back: "Retour", next: "Continuer", send: "Envoyer la demande", sendVisit: "Réserver ma visite", sending: "Envoi…",
    required: "Merci de remplir les champs marqués d'un *.", emailBad: "Merci d'indiquer une adresse e-mail valide.", consentNeeded: "Merci de cocher la case pour confirmer.",
    doneTitle: "Merci", doneApply: "Votre demande a bien été reçue.", doneVisit: "Votre demande de visite a bien été reçue.",
    doneWait: "Cette classe est actuellement complète : votre enfant est inscrit sur notre liste d'attente. Nous vous contacterons dès qu'une place se libère.",
    ref: "Votre référence", emailSent: "Une confirmation a été envoyée à votre adresse e-mail.",
    nextTitle: "Les prochaines étapes", nextSteps: ["Notre équipe étudie votre demande", "Vous visitez l'école et rencontrez notre équipe", "Vous recevez votre offre par e-mail"],
    privacyLink: "Politique de confidentialité", website: "bischoolci.org",
    offerTitle: (c) => `Une place pour ${c}`, offerBody: (c, g, y) => `Nous avons le plaisir d'offrir à ${c} une place en ${g} pour l'année scolaire ${y}.`,
    offerExpires: (d) => `Merci de répondre avant le ${d}.`, fee: (f) => `Frais d'inscription : ${f}.`, sign: "Tapez votre nom complet pour signer",
    accept: "Accepter la place", decline: "Refuser l'offre", offerAccepted: "Vous avez accepté la place. Nous vous contacterons pour les frais d'inscription et les prochaines étapes.",
    offerDeclined: "Merci de nous avoir informés. Nous souhaitons le meilleur à votre famille.", offerGone: "Cette offre n'est plus ouverte. Merci de contacter l'école."
  }
};

// Same palette and type as the printed Registration Form 2027–2028.
const M = "#5C1220";      // maroon
const INK = "#1E1B1C";    // text and strong rules
const GREY = "#6B6366";   // labels, secondary text
const LINE = "#B9B1B4";   // field underline
const SOFT = "#DDD6D8";   // light rules
const TINT = "#F6F3F4";   // panels
const SERIF = "'Cormorant Garamond', Georgia, serif";
const SANS = "'Inter', system-ui, sans-serif";

const CSS = `
.ap { min-height: 100vh; background: ${TINT}; color: ${INK}; font-family: ${SANS}; font-size: 15px; line-height: 1.5; -webkit-font-smoothing: antialiased; padding: 0 0 48px; font-variant-numeric: lining-nums; }
.ap * { box-sizing: border-box; }
.ap-bar { max-width: 860px; margin: 0 auto; padding: 18px 20px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.ap-bar a { color: ${GREY}; font-size: 13px; text-decoration: none; letter-spacing: .02em; }
.ap-bar a:hover { color: ${M}; }
.ap-lang { display: flex; gap: 2px; }
.ap-lang button { background: transparent; border: 0; border-bottom: 1px solid transparent; color: ${GREY}; padding: 4px 8px; font: 500 12px ${SANS}; letter-spacing: .18em; cursor: pointer; }
.ap-lang button.on { color: ${M}; border-bottom-color: ${M}; }
.ap-paper { max-width: 860px; margin: 0 auto; background: #fff; border: 1px solid ${SOFT}; padding: 56px 64px 34px; }
@media (max-width: 640px) { .ap-paper { padding: 32px 20px 26px; border-left: 0; border-right: 0; } }
.ap-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; padding-bottom: 16px; border-bottom: 1px solid ${INK}; }
.ap-head img { height: 84px; width: auto; display: block; }
.ap-sub { margin: -4px 0 14px; font-size: 14px; color: ${GREY}; }
.ap-head-r { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; text-align: right; }
.ap-eyebrow { font-size: 12px; font-weight: 500; letter-spacing: .18em; text-transform: uppercase; color: ${M}; }
.ap-head h1 { margin: 0; font: 600 clamp(28px, 5vw, 38px)/1 ${SERIF}; color: ${INK}; }
@media (max-width: 480px) { .ap-head { flex-direction: column; align-items: flex-start; } .ap-head-r { align-items: flex-start; text-align: left; } .ap-head img { height: 68px; } }
.ap-intro { margin: 14px 0 30px; font: italic 500 18px/1.4 ${SERIF}; color: ${GREY}; }
.ap-choices { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; margin-bottom: 34px; }
@media (max-width: 560px) { .ap-choices { grid-template-columns: 1fr; gap: 14px; } }
.ap-choice { text-align: left; border: 0; border-bottom: 1px solid ${SOFT}; background: transparent; padding: 4px 0 14px; cursor: pointer; display: flex; gap: 12px; align-items: flex-start; font: inherit; color: inherit; }
.ap-choice b { display: block; font: 600 19px/1.2 ${SERIF}; margin-bottom: 3px; color: ${INK}; }
.ap-choice span.t { font-size: 13px; color: ${GREY}; line-height: 1.45; }
.ap-choice.on { border-bottom-color: ${M}; }
.ap-choice.on b { color: ${M}; }
.ap-box { width: 14px; height: 14px; border: 1px solid ${INK}; flex: none; display: inline-flex; align-items: center; justify-content: center; margin-top: 4px; background: #fff; }
.ap-box.on { background: ${M}; border-color: ${M}; color: #fff; }
.ap-steps { display: flex; gap: 18px; margin: 0 0 30px; padding: 0; list-style: none; flex-wrap: wrap; }
.ap-steps li { font-size: 12px; font-weight: 500; letter-spacing: .1em; text-transform: uppercase; color: ${LINE}; display: flex; align-items: baseline; gap: 6px; }
.ap-steps li b { font: 600 15px ${SERIF}; letter-spacing: .05em; }
.ap-steps li.done { color: ${GREY}; }
.ap-steps li.on { color: ${M}; }
@media (max-width: 560px) { .ap-steps li:not(.on) span { display: none; } }
.ap-sec { display: flex; align-items: baseline; gap: 14px; border-bottom: 1px solid ${INK}; padding-bottom: 8px; margin: 0 0 10px; }
.ap-sec span { font: 600 18px ${SERIF}; color: ${M}; letter-spacing: .05em; }
.ap-sec h2 { margin: 0; font: 600 26px/1.1 ${SERIF}; color: ${INK}; }
.ap .lead { margin: 0 0 24px; color: ${GREY}; font-size: 14px; line-height: 1.6; }
.ap h3 { font: 600 18px ${SERIF}; color: ${M}; margin: 28px 0 12px; }
.ap h3 i { font: 400 12px ${SANS}; letter-spacing: .1em; text-transform: uppercase; color: ${GREY}; font-style: normal; margin-left: 6px; }
.ap-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 22px 28px; }
.ap-grid.three { grid-template-columns: 1fr 1fr 1fr; }
@media (max-width: 640px) { .ap-grid, .ap-grid.three { grid-template-columns: 1fr; } }
.ap-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 40px; }
@media (max-width: 640px) { .ap-cols { grid-template-columns: 1fr; } }
.ap-cols .ap-grid { grid-template-columns: 1fr; }
.ap-f { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.ap-f.full { grid-column: 1 / -1; }
.ap-f label, .ap-f .lbl { font-size: 12px; font-weight: 500; letter-spacing: .1em; text-transform: uppercase; color: ${GREY}; }
.ap-f label em { color: ${M}; font-style: normal; }
.ap-f label i { font-weight: 400; color: ${LINE}; font-style: normal; text-transform: none; letter-spacing: 0; }
.ap-f .hint { font-size: 12px; color: ${GREY}; font-style: italic; }
.ap input[type=text], .ap input[type=email], .ap input[type=tel], .ap input[type=date], .ap select {
  width: 100%; min-height: 40px; padding: 8px 0 6px; border: 0; border-bottom: 1px solid ${LINE}; border-radius: 0; background: transparent;
  font: 15px ${SANS}; color: ${INK}; transition: border-color .15s; -webkit-appearance: none; appearance: none; }
.ap textarea { width: 100%; min-height: 96px; padding: 10px 12px; border: 1px solid ${SOFT}; border-radius: 0; background: #fff; font: 15px/1.55 ${SANS}; color: ${INK}; resize: vertical; }
.ap input::placeholder, .ap textarea::placeholder { color: #C9C2C5; }
.ap select { background-image: linear-gradient(45deg, transparent 50%, ${INK} 50%), linear-gradient(135deg, ${INK} 50%, transparent 50%);
  background-position: calc(100% - 10px) 18px, calc(100% - 5px) 18px; background-size: 5px 5px; background-repeat: no-repeat; padding-right: 24px; }
.ap input:focus, .ap select:focus { outline: none; border-bottom: 1px solid ${M}; box-shadow: 0 1px 0 ${M}; }
.ap textarea:focus { outline: none; border-color: ${M}; }
.ap .bad input, .ap .bad select { border-bottom-color: #B23A3A; box-shadow: 0 1px 0 #B23A3A; }
.ap .bad label { color: #B23A3A; }
.ap-ticks { display: flex; flex-wrap: wrap; gap: 6px 26px; padding: 9px 0 6px; border-bottom: 1px solid transparent; }
.ap-tick { display: inline-flex; align-items: center; gap: 8px; background: none; border: 0; padding: 0; font: 15px ${SANS}; color: ${INK}; cursor: pointer; }
.ap-tick .ap-box { margin-top: 0; }
.ap-docs { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 28px; }
@media (max-width: 560px) { .ap-docs { grid-template-columns: 1fr; } }
.ap-doc { border-bottom: 1px solid ${LINE}; padding: 12px 0; display: flex; align-items: center; gap: 14px; cursor: pointer; }
.ap-doc:hover b { color: ${M}; }
.ap-doc .ic { width: 34px; height: 34px; border: 1px solid ${INK}; color: ${INK}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ap-doc.has .ic { background: ${M}; border-color: ${M}; color: #fff; }
.ap-doc b { display: block; font: 600 17px/1.2 ${SERIF}; }
.ap-doc small { display: block; font-size: 12px; color: ${GREY}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 260px; margin-top: 2px; }
.ap-slots { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; }
@media (max-width: 560px) { .ap-slots { grid-template-columns: 1fr; } }
.ap-slot { border: 0; border-bottom: 1px solid ${SOFT}; padding: 14px 0; background: transparent; text-align: left; cursor: pointer; font: inherit; color: inherit; display: flex; gap: 12px; align-items: flex-start; }
.ap-slot b { display: block; font: 600 18px/1.2 ${SERIF}; }
.ap-slot b::first-letter { text-transform: uppercase; }
.ap-slot span.t { font-size: 13px; color: ${GREY}; }
.ap-slot.on { border-bottom-color: ${M}; }
.ap-slot.on b { color: ${M}; }
.ap-review { margin-bottom: 18px; }
.ap-review-h { display: flex; justify-content: space-between; align-items: center; padding: 10px 16px; background: ${TINT}; }
.ap-review-h b { font-size: 12px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: ${M}; }
.ap-review-h button { background: none; border: 0; color: ${M}; font: 500 13px ${SANS}; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
.ap-review dl { margin: 0; padding: 12px 16px 4px; display: grid; grid-template-columns: 200px 1fr; gap: 8px 16px; font-size: 14px; }
@media (max-width: 560px) { .ap-review dl { grid-template-columns: 1fr; gap: 2px; } .ap-review dd { margin-bottom: 8px; } }
.ap-review dt { font-size: 12px; letter-spacing: .1em; text-transform: uppercase; color: ${GREY}; padding-top: 2px; }
.ap-review dd { margin: 0; white-space: pre-wrap; }
.ap-consent { display: flex; gap: 12px; align-items: flex-start; margin: 24px 0 4px; cursor: pointer; font: italic 500 17px/1.4 ${SERIF}; color: ${INK}; background: none; border: 0; padding: 0; text-align: left; }
.ap-err { color: #B23A3A; font-size: 14px; margin: 16px 0 0; }
.ap-nav { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 36px; }
.ap-btn { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 48px; padding: 0 28px; border-radius: 0; border: 1px solid ${M}; background: ${M}; color: #fff; font: 600 12px ${SANS}; letter-spacing: .16em; text-transform: uppercase; cursor: pointer; transition: background .15s; }
.ap-btn:hover { background: #3A0A14; }
.ap-btn:disabled { opacity: .6; cursor: default; }
.ap-btn.ghost { background: transparent; color: ${GREY}; border-color: transparent; padding: 0 2px; }
.ap-btn.ghost:hover { color: ${M}; }
.ap-btn.line { background: transparent; color: ${M}; }
.ap-btn.line:hover { background: ${TINT}; }
@media (max-width: 480px) { .ap-nav .ap-btn:not(.ghost) { flex: 1; } }
.ap-done { padding: 6px 0 0; }
.ap-done .refbox { display: inline-flex; flex-direction: column; gap: 4px; margin: 22px 0 6px; padding: 14px 22px; background: ${TINT}; }
.ap-done .refbox small { font-size: 12px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: ${M}; }
.ap-done .refbox b { font: 600 30px ${SERIF}; letter-spacing: .12em; color: ${INK}; }
.ap-next { margin: 0; padding: 0; list-style: none; counter-reset: s; }
.ap-next li { counter-increment: s; display: flex; gap: 14px; align-items: baseline; padding: 12px 0; border-bottom: 1px solid ${SOFT}; font-size: 15px; }
.ap-next li::before { content: counter(s, decimal-leading-zero); font: 600 18px ${SERIF}; color: ${M}; width: 26px; }
.ap-note { background: ${TINT}; padding: 14px 16px; font-size: 14px; color: ${INK}; margin: 0 0 18px; line-height: 1.55; }
.ap-loading { color: ${GREY}; margin: 0; }
.ap-foot { margin-top: 44px; display: flex; justify-content: space-between; gap: 10px 20px; flex-wrap: wrap; font-size: 12px; color: ${GREY}; border-top: 1px solid ${SOFT}; padding-top: 10px; }
.ap-foot a { color: ${M}; }
`;

const fmtSlot = (iso, lang) => {
  const d = new Date(iso);
  const loc = lang === "fr" ? "fr-FR" : "en-GB";
  return {
    day: d.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Abidjan" }),
    time: d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Abidjan" })
  };
};
const gradeLabel = (g, lang) => (g ? GRADE_LABEL[lang][g] || g : "");
const fmtDob = (d, lang) => (d ? new Date(d + "T12:00:00").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) : "");
const yearLabel = (y) => String(y || "").replace("-", "–");
const Box = ({ on }) => <span className={`ap-box${on ? " on" : ""}`}>{on && <Check size={10} strokeWidth={3} />}</span>;

export default function ApplyPage() {
  const params = new URLSearchParams(window.location.search);
  const [lang, setLang] = useState(params.get("lang") === "en" ? "en" : params.get("lang") === "fr" ? "fr" : (navigator.language || "").startsWith("fr") ? "fr" : "en");
  const [year, setYear] = useState("2027-2028");
  const [kind, setKind] = useState(params.get("visit") ? "visit" : "application");
  const t = T[lang];
  const offer = params.get("offer");
  const title = offer ? t.titleOffer : kind === "visit" ? t.titleVisit : t.titleApply;
  useEffect(() => {
    document.title = `${title} ${yearLabel(year)} · BrightSteps International School`;
    document.documentElement.lang = lang;
  }, [lang, year, title]);
  const site = lang === "fr" ? "https://www.bischoolci.org/index-fr.html" : "https://www.bischoolci.org";
  return (
    <div className="ap">
      <style>{CSS}</style>
      <div className="ap-bar">
        <a href={site}>← {t.website}</a>
        <div className="ap-lang" role="group" aria-label="Language">
          <button className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>EN</button>
          <button className={lang === "fr" ? "on" : ""} onClick={() => setLang("fr")}>FR</button>
        </div>
      </div>
      <main className="ap-paper">
        <header className="ap-head">
          <SchoolLogoImg />
          <div className="ap-head-r">
            <span className="ap-eyebrow">{t.admissions(yearLabel(year))}</span>
            <h1>{title}</h1>
          </div>
        </header>
        {!offer && <p className="ap-intro">{kind === "visit" ? t.introVisit : t.intro}</p>}
        {offer ? <div style={{ marginTop: 30 }}><Offer token={offer} t={t} lang={lang} /></div> : <ApplyFlow t={t} lang={lang} onYear={setYear} kind={kind} setKind={setKind} />}
        <footer className="ap-foot">
          <span>{ADDRESS}</span>
          <a href={lang === "fr" ? "https://www.bischoolci.org/privacy-policy-fr.html" : "https://www.bischoolci.org/privacy-policy.html"}>{t.privacyLink}</a>
        </footer>
      </main>
    </div>
  );
}

function Field({ label, req, opt, hint, full, bad, children, t }) {
  return (
    <div className={`ap-f${full ? " full" : ""}${bad ? " bad" : ""}`}>
      <label>{label}{req && <em> *</em>}{opt && <i> ({t.optional})</i>}</label>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

function Section({ n, title }) {
  return <div className="ap-sec"><span>{String(n).padStart(2, "0")}</span><h2>{title}</h2></div>;
}

function ApplyFlow({ t, lang, onYear, kind, setKind }) {
  const [info, setInfo] = useState(null);
  const [step, setStep] = useState(0);
  const [f, setF] = useState({});
  const [files, setFiles] = useState({});
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [missing, setMissing] = useState([]);
  const [done, setDone] = useState(null);
  useEffect(() => {
    supabase.rpc("adm_public_info").then(({ data }) => {
      setInfo(data || { open: false });
      if (data?.school_year) onYear(data.school_year);
    });
  }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const txt = (k, type = "text", extra = {}) => <input type={type} value={f[k] || ""} onChange={set(k)} {...extra} />;
  const steps = kind === "application" ? t.stepsApply : t.stepsVisit;
  const last = steps.length - 1;
  const top = () => window.scrollTo({ top: 0, behavior: "smooth" });

  if (!info) return <p className="ap-loading">…</p>;
  if (!info.open) return <p className="lead" style={{ margin: 0 }}>{t.closed}</p>;

  if (done) {
    return (
      <div className="ap-done">
        <Section n={"✓"} title={t.doneTitle} />
        <p className="lead" style={{ marginBottom: 0 }}>{done.stage === "waitlist" ? t.doneWait : kind === "visit" ? t.doneVisit : t.doneApply} {t.emailSent}</p>
        <div className="refbox"><small>{t.ref}</small><b>{done.ref}</b></div>
        <h3>{t.nextTitle}</h3>
        <ol className="ap-next">{t.nextSteps.map((s) => <li key={s}>{s}</li>)}</ol>
      </div>
    );
  }

  const need = ({
    application: [["child_first_name", "child_last_name", "child_dob", "grade"], ["parent1_name", "parent1_email", "parent1_phone"], [], []],
    visit: [[], ["child_first_name", "grade", "parent1_name", "parent1_email", "parent1_phone"], []]
  }[kind][step]) || [];

  function go(n) {
    setErr("");
    if (n > step) {
      const miss = need.filter((k) => !String(f[k] || "").trim());
      setMissing(miss);
      if (miss.length) return setErr(t.required);
      if (need.includes("parent1_email") && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.parent1_email.trim())) { setMissing(["parent1_email"]); return setErr(t.emailBad); }
    }
    setMissing([]);
    setStep(n);
    top();
  }

  function choose(k) {
    setKind(k); setStep(0); setErr(""); setMissing([]);
  }

  async function submit() {
    setErr("");
    if (!consent) return setErr(t.consentNeeded);
    setBusy(true);
    try {
      const folder = `applications/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      const documents = [];
      if (kind === "application") {
        for (const k of DOCS) {
          if (files[k]) {
            const up = await uploadAttachment(files[k], folder);
            documents.push({ kind: k, path: up.path, name: files[k].name });
          }
        }
      }
      const { data, error } = await supabase.rpc("adm_public_submit", { p: { ...f, kind, language: lang, documents } });
      if (error) throw error;
      supabase.functions.invoke("notify-admissions", { body: { id: data.id } }).catch(() => {});
      setDone(data);
      top();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  }

  const bad = (k) => missing.includes(k);
  const gradeSelect = (
    <select value={f.grade || ""} onChange={set("grade")}>
      <option value="">{t.select}</option>
      {GRADES.map((g) => <option key={g} value={g}>{gradeLabel(g, lang)}</option>)}
    </select>
  );
  const nationalitySelect = (k) => (
    <select value={f[k] || ""} onChange={set(k)}>
      <option value="">{t.select}</option>
      <option value="Cote d'Ivoire">{countryLabel("Cote d'Ivoire", lang)}</option>
      <option disabled>──────────</option>
      {f[k] && !COUNTRIES.includes(f[k]) && <option value={f[k]}>{f[k]}</option>}
      {countriesSorted(lang).filter((c) => c !== "Cote d'Ivoire").map((c) => <option key={c} value={c}>{countryLabel(c, lang)}</option>)}
    </select>
  );
  const slotObj = info.slots.find((s) => s.id === f.visit_slot_id);
  const n = step + 1;

  let body = null;
  if (kind === "visit" && step === 0) {
    body = (
      <>
        <Section n={n} title={t.slot} />
        <p className="lead">{t.visitHint}</p>
        {info.slots.length === 0 && <p className="ap-note">{t.noSlots}</p>}
        <div className="ap-slots">
          {info.slots.map((s) => {
            const x = fmtSlot(s.starts_at, lang);
            const on = f.visit_slot_id === s.id;
            return (
              <button key={s.id} className={`ap-slot${on ? " on" : ""}`} onClick={() => setF({ ...f, visit_slot_id: s.id })}>
                <Box on={on} />
                <span><b>{x.day}</b><span className="t">{x.time}{s.kind === "open_day" ? (lang === "fr" ? " · Portes ouvertes" : " · Open morning") : ""}</span></span>
              </button>
            );
          })}
        </div>
      </>
    );
  } else if (kind === "application" && step === 0) {
    body = (
      <>
        <Section n={n} title={t.stepsApply[0]} />
        <p className="lead">{t.childLead}</p>
        <div className="ap-grid">
          <Field t={t} label={t.last} req bad={bad("child_last_name")}>{txt("child_last_name", "text", { autoComplete: "off" })}</Field>
          <Field t={t} label={t.first} req bad={bad("child_first_name")}>{txt("child_first_name", "text", { autoComplete: "off" })}</Field>
        </div>
        <div className="ap-grid three" style={{ marginTop: 22 }}>
          <Field t={t} label={t.dob} req bad={bad("child_dob")}>{txt("child_dob", "date")}</Field>
          <div className="ap-f">
            <span className="lbl">{t.gender}</span>
            <div className="ap-ticks">
              {[["Female", t.girl], ["Male", t.boy]].map(([v, l]) => (
                <button key={v} type="button" className="ap-tick" onClick={() => setF({ ...f, child_gender: f.child_gender === v ? "" : v })}><Box on={f.child_gender === v} />{l}</button>
              ))}
            </div>
          </div>
          <Field t={t} label={t.nationality}>{nationalitySelect("child_nationality")}</Field>
        </div>
        <div className="ap-grid" style={{ marginTop: 22 }}>
          <Field t={t} label={t.nationality2} opt>{nationalitySelect("child_nationality2")}</Field>
          <Field t={t} label={t.siblings} opt hint={t.siblingsHint}>{txt("siblings")}</Field>
        </div>
        <div className="ap-grid" style={{ marginTop: 22 }}>
          <Field t={t} label={t.grade} req bad={bad("grade")}>{gradeSelect}</Field>
          <Field t={t} label={t.current}>{txt("current_school")}</Field>
          <Field t={t} label={t.languages} full>{txt("languages")}</Field>
          <Field t={t} label={t.needs} opt hint={t.needsHint} full><textarea value={f.learning_needs || ""} onChange={set("learning_needs")} /></Field>
        </div>
      </>
    );
  } else if (step === 1) {
    const parent1 = (
      <div>
        <h3>{t.parent}</h3>
        <div className="ap-grid">
          <Field t={t} label={t.name} req bad={bad("parent1_name")}>{txt("parent1_name", "text", { autoComplete: "name" })}</Field>
          <Field t={t} label={t.relationship}>{txt("parent1_relationship", "text", { placeholder: lang === "fr" ? "Mère, père, tuteur…" : "Mother, father, guardian…" })}</Field>
          <Field t={t} label={t.phone} req bad={bad("parent1_phone")}>{txt("parent1_phone", "tel", { autoComplete: "tel", placeholder: "+225" })}</Field>
          <Field t={t} label={t.email} req bad={bad("parent1_email")}>{txt("parent1_email", "email", { autoComplete: "email" })}</Field>
        </div>
      </div>
    );
    body = (
      <>
        <Section n={n} title={steps[1]} />
        <p className="lead">{t.familyLead}</p>
        {kind === "visit" && (
          <>
            <h3>{t.child}</h3>
            <div className="ap-grid">
              <Field t={t} label={t.first} req bad={bad("child_first_name")}>{txt("child_first_name")}</Field>
              <Field t={t} label={t.grade} req bad={bad("grade")}>{gradeSelect}</Field>
            </div>
          </>
        )}
        {kind === "application" ? (
          <>
            <div className="ap-cols">
              {parent1}
              <div>
                <h3>{t.parent2}<i>{t.optional}</i></h3>
                <div className="ap-grid">
                  <Field t={t} label={t.name}>{txt("parent2_name")}</Field>
                  <Field t={t} label={t.relationship}>{txt("parent2_relationship")}</Field>
                  <Field t={t} label={t.phone}>{txt("parent2_phone", "tel", { placeholder: "+225" })}</Field>
                  <Field t={t} label={t.email}>{txt("parent2_email", "email")}</Field>
                </div>
              </div>
            </div>
            <div className="ap-grid" style={{ marginTop: 22 }}>
              <Field t={t} label={t.address} full>{txt("home_address")}</Field>
            </div>
            <h3>{t.emergency}<i>{t.optional}</i></h3>
            <p className="ap-sub">{t.emergencyLead}</p>
            <div className="ap-grid three">
              <Field t={t} label={t.name}>{txt("emergency_name")}</Field>
              <Field t={t} label={t.relationship}>{txt("emergency_relationship")}</Field>
              <Field t={t} label={t.phone}>{txt("emergency_phone", "tel", { placeholder: "+225" })}</Field>
            </div>
          </>
        ) : parent1}
        <h3>{t.knowYou}</h3>
        <div className="ap-grid">
          <Field t={t} label={t.how}>
            <select value={f.source || ""} onChange={set("source")}>
              <option value="">{t.select}</option>
              {SOURCES[lang].map((s, i) => <option key={s} value={SOURCE_VALUES[i]}>{s}</option>)}
            </select>
          </Field>
          <Field t={t} label={t.referred} opt>{txt("referred_by")}</Field>
          <Field t={t} label={t.message} opt full><textarea value={f.parent_message || ""} onChange={set("parent_message")} /></Field>
        </div>
        <input type="text" value={f.website || ""} onChange={set("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1 }} />
      </>
    );
  } else if (kind === "application" && step === 2) {
    body = (
      <>
        <Section n={n} title={t.docsTitle} />
        <p className="lead">{t.docsText}</p>
        <div className="ap-docs">
          {DOCS.map((k) => (
            <label key={k} className={`ap-doc${files[k] ? " has" : ""}`}>
              <span className="ic">{files[k] ? <Check size={16} /> : <UploadCloud size={16} />}</span>
              <span style={{ minWidth: 0 }}>
                <b>{t.docLabels[k]}</b>
                <small>{files[k] ? files[k].name : t.upload}</small>
              </span>
              <input type="file" accept="image/*,application/pdf" hidden onChange={(e) => setFiles({ ...files, [k]: e.target.files?.[0] })} />
            </label>
          ))}
        </div>
      </>
    );
  } else if (step === last) {
    const sec = (title, goto, rows) => (
      <div className="ap-review">
        <div className="ap-review-h"><b>{title}</b><button onClick={() => { setStep(goto); top(); }}>{t.edit}</button></div>
        <dl>{rows.filter(([, v]) => v).flatMap(([k, v]) => [<dt key={k + "-t"}>{k}</dt>, <dd key={k + "-d"}>{v}</dd>])}</dl>
      </div>
    );
    const slotText = slotObj ? `${fmtSlot(slotObj.starts_at, lang).day}, ${fmtSlot(slotObj.starts_at, lang).time}` : t.callYou;
    body = (
      <>
        <Section n={n} title={t.review} />
        <p className="lead">{t.reviewLead}</p>
        {kind === "visit" && sec(t.stepsVisit[0], 0, [[t.stepsVisit[0], slotText]])}
        {sec(t.child, kind === "visit" ? 1 : 0, [
          [t.name, [f.child_first_name, f.child_last_name].filter(Boolean).join(" ")],
          [t.grade, gradeLabel(f.grade, lang)],
          [t.dob, fmtDob(f.child_dob, lang)],
          [t.sexReview, f.child_gender === "Female" ? t.female : f.child_gender === "Male" ? t.male : ""],
          [t.nationality, [f.child_nationality, f.child_nationality2].filter(Boolean).map((c) => countryLabel(c, lang)).join(", ")],
          [t.current, f.current_school],
          [t.languages, f.languages],
          [t.siblings, f.siblings],
          [t.needsReview, f.learning_needs]
        ])}
        {sec(kind === "visit" ? t.parent : t.stepsApply[1], 1, [
          [t.name, f.parent1_name], [t.relationship, f.parent1_relationship], [t.email, f.parent1_email], [t.phone, f.parent1_phone],
          [t.parent2, [f.parent2_name, f.parent2_relationship, f.parent2_phone, f.parent2_email].filter(Boolean).join(" · ")], [t.address, f.home_address],
          [t.emergency, [f.emergency_name, f.emergency_relationship, f.emergency_phone].filter(Boolean).join(" · ")],
          [t.source, f.source ? SOURCES[lang][SOURCE_VALUES.indexOf(f.source)] || f.source : ""],
          [t.referred, f.referred_by],
          [t.message2, f.parent_message]
        ])}
        {kind === "application" && sec(t.docsTitle, 2, DOCS.map((k) => [t.docLabels[k], files[k] ? files[k].name : "—"]))}
        <button type="button" className="ap-consent" onClick={() => setConsent(!consent)} aria-pressed={consent}><Box on={consent} /><span>{t.consent}</span></button>
      </>
    );
  }

  return (
    <>
      {step === 0 && (
        <div className="ap-choices">
          <button className={`ap-choice${kind === "application" ? " on" : ""}`} onClick={() => choose("application")}>
            <Box on={kind === "application"} /><div><b>{t.applyCard[0]}</b><span className="t">{t.applyCard[1]}</span></div>
          </button>
          <button className={`ap-choice${kind === "visit" ? " on" : ""}`} onClick={() => choose("visit")}>
            <Box on={kind === "visit"} /><div><b>{t.visitCard[0]}</b><span className="t">{t.visitCard[1]}</span></div>
          </button>
        </div>
      )}
      <ol className="ap-steps">
        {steps.map((s, i) => <li key={s} className={i === step ? "on" : i < step ? "done" : ""}><b>{String(i + 1).padStart(2, "0")}</b><span>{s}</span></li>)}
      </ol>
      {body}
      {err && <p className="ap-err">{err}</p>}
      <div className="ap-nav">
        {step > 0 ? <button className="ap-btn ghost" onClick={() => go(step - 1)}><ArrowLeft size={16} />{t.back}</button> : <span />}
        {step < last
          ? <button className="ap-btn" onClick={() => go(step + 1)}>{t.next}<ArrowRight size={16} /></button>
          : <button className="ap-btn" disabled={busy} onClick={submit}>{busy ? t.sending : kind === "visit" ? t.sendVisit : t.send}</button>}
      </div>
    </>
  );
}

function Offer({ token, t, lang }) {
  const [o, setO] = useState(undefined);
  const [name, setName] = useState("");
  const [result, setResult] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { supabase.rpc("adm_offer_get", { p_token: token }).then(({ data }) => setO(data || null)); }, [token]);
  if (o === undefined) return <p className="ap-loading">…</p>;
  if (result) {
    return (
      <div className="ap-done">
        <Section n={"✓"} title={t.doneTitle} />
        <p className="lead">{result === "accepted" ? t.offerAccepted : t.offerDeclined}</p>
      </div>
    );
  }
  if (!o || o.stage !== "offered") return <p className="lead" style={{ margin: 0 }}>{t.offerGone}</p>;
  async function respond(accept) {
    setErr("");
    const { data, error } = await supabase.rpc("adm_offer_respond", { p_token: token, p_accept: accept, p_signed_by: name });
    if (error) return setErr(error.message);
    if (o.id) supabase.functions.invoke("notify-admissions", { body: { id: o.id } }).catch(() => {});
    setResult(data);
  }
  const exp = o.expires ? new Date(o.expires + "T12:00:00").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
  return (
    <>
      <Section n={1} title={t.offerTitle(o.child)} />
      <p className="lead">{t.offerBody(o.child, gradeLabel(o.grade, lang), o.school_year)} {exp && t.offerExpires(exp)}</p>
      {o.fee && <p className="ap-note">{t.fee(o.fee)}</p>}
      <div className="ap-f"><label>{t.sign}<em> *</em></label><input type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
      {err && <p className="ap-err">{err}</p>}
      <div className="ap-nav">
        <button className="ap-btn ghost" onClick={() => respond(false)}>{t.decline}</button>
        <button className="ap-btn" onClick={() => respond(true)}>{t.accept}<Check size={16} /></button>
      </div>
    </>
  );
}

// The school logo uploaded in Settings.
function SchoolLogoImg() {
  const url = useSchoolLogo();
  // The standard logo file has wide white margins; use the tightly cropped copy so it shows larger and sharper.
  const src = !url || url === "/school-logo.png" || url === "/logo.png" ? "/school-logo-tight.png" : url;
  return <img src={src} alt="BrightSteps International School" />;
}
