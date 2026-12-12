// Languages: one language with its level and goal, vocabulary cards with spaced repetition,
// and study sessions (time) that feed streaks, Consistência and the monthly report.
import { shiftDay } from "./dates.js";

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const LEVEL_NAME = { A1: "Iniciante", A2: "Básico", B1: "Intermédio", B2: "Intermédio alto", C1: "Avançado", C2: "Proficiente" };
export const SESSION_KINDS = {
  aula: "Aula", app: "App", leitura: "Leitura", escuta: "Ouvir (séries, podcasts)", conversa: "Conversa", escrita: "Escrita", revisao: "Revisão de palavras"
};
// Common languages, with the code used for the voice that reads the cards aloud.
export const KNOWN_LANGUAGES = [
  ["en", "Inglês", "en-GB"], ["es", "Espanhol", "es-ES"], ["fr", "Francês", "fr-FR"], ["de", "Alemão", "de-DE"],
  ["it", "Italiano", "it-IT"], ["nl", "Neerlandês", "nl-NL"], ["ja", "Japonês", "ja-JP"], ["zh", "Chinês", "zh-CN"],
  ["ko", "Coreano", "ko-KR"], ["ru", "Russo", "ru-RU"], ["ar", "Árabe", "ar-SA"], ["pl", "Polaco", "pl-PL"]
];
export const voiceFor = code => (KNOWN_LANGUAGES.find(l => l[0] === code) || [])[2] || code || "en-GB";
export const DEFAULT_LANGUAGE = { id: "en", name: "Inglês", code: "en", level: "B1", goal: "B2", goalDate: "", minutesPerDay: 20 };
/** The languages being learned (English when nothing is set yet). */
export const languagesOf = config => {
  const l = config && Array.isArray(config.languages) ? config.languages : null;
  return l && l.length ? l : [DEFAULT_LANGUAGE];
};
export const languageOf = (config, id) => { const all = languagesOf(config); return all.find(l => l.id === id) || all[0] };
/** Cards and sessions saved before languages had ids belong to the first language. */
export const ofLang = (list, id, config) => {
  const first = languagesOf(config)[0].id;
  return (list || []).filter(x => (x.lang || first) === id);
};

const daysBetween = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);

/* ---------------- spaced repetition ----------------
   SM-2 with four answers. A new card is due today. "De novo" brings it back in this same
   review and tomorrow; the others push it further each time it is right. */
export const GRADES = { again: "De novo", hard: "Difícil", good: "Bem", easy: "Fácil" };

export function newCard({ front, back = "", example = "" }, today) {
  return { front: String(front).trim(), back: String(back).trim(), example: String(example).trim(), ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today, created: today, lastReview: "" };
}

/** The card after one answer. Intervals are whole days. */
export function review(card, grade, today) {
  let ease = Number(card.ease) || 2.5, interval = Number(card.interval) || 0, reps = Number(card.reps) || 0, lapses = Number(card.lapses) || 0;
  if (grade === "again") {
    lapses += reps > 0 ? 1 : 0; reps = 0; interval = 1; ease = Math.max(1.3, ease - 0.2);
  } else {
    if (grade === "hard") ease = Math.max(1.3, ease - 0.15);
    if (grade === "easy") ease = ease + 0.15;
    if (reps === 0) interval = grade === "easy" ? 4 : grade === "hard" ? 1 : 2;
    else if (reps === 1) interval = grade === "easy" ? 8 : grade === "hard" ? 3 : 6;
    else interval = Math.round(interval * (grade === "hard" ? 1.2 : grade === "easy" ? ease * 1.3 : ease));
    interval = Math.min(Math.max(1, interval), 365);
    reps += 1;
  }
  return { ...card, ease: Math.round(ease * 100) / 100, interval, reps, lapses, due: shiftDay(today, interval), lastReview: today };
}

/** Days until the next review for each answer, for the buttons ("Bem, 6 dias"). */
export const preview = (card, today) => Object.fromEntries(Object.keys(GRADES).map(g => [g, review(card, g, today).interval]));

export const dueCards = (cards, today) => (cards || []).filter(c => !c.suspended && (c.due || today) <= today)
  .sort((a, b) => (a.reps === 0) - (b.reps === 0) || String(a.due).localeCompare(String(b.due)));

/** New = never answered; learning = interval under 21 days; known = 21 days or more. */
export function cardStats(cards, today) {
  const c = cards || [];
  return {
    total: c.length,
    due: dueCards(c, today).length,
    fresh: c.filter(x => !x.reps && !x.lastReview).length,
    learning: c.filter(x => x.lastReview && (Number(x.interval) || 0) < 21).length,
    known: c.filter(x => (Number(x.interval) || 0) >= 21).length,
    tomorrow: c.filter(x => !x.suspended && x.due === shiftDay(today, 1)).length
  };
}

/* ---------------- quick capture ----------------
   "kitchen = cozinha", "kitchen = cozinha; the kitchen is small", or by voice
   "kitchen quer dizer cozinha". */
export function parseWord(text) {
  let t = String(text || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!t) return null;
  t = t.replace(/\s+(?:igual a|quer dizer|significa|é igual a)\s+/i, " = ");
  const m = t.match(/^(?:palavra|inglês|ingles|word)?:?\s*([^=;|]{1,80}?)\s*=\s*([^;|]{1,120}?)\s*(?:[;|]\s*(.{1,200}))?$/i);
  if (!m) return null;
  const front = m[1].trim(), back = m[2].trim();
  if (!front || !back || /^\d+([.,]\d+)?$/.test(front)) return null;
  return { front, back, example: (m[3] || "").trim() };
}

/** Text shared from another app: a word, an expression or a sentence to turn into a card. */
export function fromShared(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  const p = parseWord(t);
  if (p) return p;
  // a long share is usually a sentence: keep it as the example, ask for the word
  return t.split(" ").length > 6 ? { front: "", back: "", example: t.slice(0, 200) } : { front: t.slice(0, 80), back: "", example: "" };
}

/* ---------------- time and streak ---------------- */
export function minutesOn(sessions, from, to) {
  return (sessions || []).filter(s => s.date >= from && s.date <= to).reduce((a, s) => a + (Number(s.minutes) || 0), 0);
}

/** Days in a row with any study (sessions or reviews), counting today only if done. */
export function streak(sessions, today) {
  const days = new Set((sessions || []).filter(s => (Number(s.minutes) || 0) > 0 || (Number(s.cards) || 0) > 0).map(s => s.date));
  let n = 0, d = days.has(today) ? today : shiftDay(today, -1);
  while (days.has(d)) { n++; d = shiftDay(d, -1) }
  return { days: n, today: days.has(today) };
}

/** This week (Monday to today) against the daily goal, and what the last 7 days averaged. */
export function pace(sessions, lang, today, monday) {
  const goal = Number(lang.minutesPerDay) || 0;
  const elapsed = daysBetween(monday, today) + 1;
  const week = minutesOn(sessions, monday, today);
  const last7 = minutesOn(sessions, shiftDay(today, -6), today);
  return { goal, week, weekGoal: goal * 7, expected: goal * elapsed, ahead: week - goal * elapsed, avg7: Math.round(last7 / 7), todayMin: minutesOn(sessions, today, today) };
}

/** Minutes per kind of study, biggest first. */
export function byKind(sessions, from, to) {
  const out = {};
  for (const s of sessions || []) if (s.date >= from && s.date <= to) out[s.kind || "app"] = (out[s.kind || "app"] || 0) + (Number(s.minutes) || 0);
  return Object.entries(out).filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]);
}

export const fmtMin = m => (m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min");
