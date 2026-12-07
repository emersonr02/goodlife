// Two-tap logging: reads "2,30 café" style input and guesses the category from the words
// typed and from what was logged before, so most expenses need only the amount and one tap.
import { shiftDay, todayKey, parseDay } from "./dates.js";
import { FINANCE_AREAS } from "../catalog/finance.js";

export const strip = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/** Words that point to an area of life (Portuguese shops, brands and habits). */
const KEYWORDS = [
  ["subscriptions", /netflix|spotify|disney|hbo|prime video|youtube|icloud|google one|chatgpt|claude|game ?pass|ps ?plus|playstation plus/],
  ["food", /supermerc|continente|pingo|lidl|mercadona|aldi|auchan|minipre|intermarch|talho|padaria|frutaria|compras|mercearia|cafe|pastel|lanche|almoc|jantar|restaurante|takeaway|uber ?eats|glovo|bolt food|mcdonald|burger|pizza|sushi|francesinha|bifana/],
  ["transport", /gasol|gasoleo|combust|galp|repsol|\bbp\b|prio|cepsa|portage|via verde|metro|andante|\buber\b|\bbolt\b|comboio|\bcp\b|estaciona|parque|oficina|pneu|revisao|lavagem/],
  ["health", /farmac|medic|dentist|consulta|analises|ginasio|suplement|whey|creatina|fisioterap/],
  ["leisure", /saida|bar\b|discoteca|cinema|steam|playstation|psn|xbox|nintendo|\bjogo|livro|bilhete|concerto|festival|viagem|hotel|airbnb|filamento|resina|impress/],
  ["personal", /roupa|sapat|tenis|cabeleir|barbe|zara|primark|decathlon|pull ?and ?bear|presente|prenda|perfume/],
  ["home", /renda|\bluz\b|edp|endesa|agua|\bgas\b|internet|\bmeo\b|\bnos\b|vodafone|\bdigi\b|ikea|leroy|condominio/]
];

/** "2,30 café", "café 2.30", "12€ gasóleo" -> { amount: 2.3, note: "café" } */
export function parseQuick(text) {
  const s = String(text || "").trim();
  const m = s.match(/(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur(?:os)?)?/i);
  if (!m) return { amount: null, note: s };
  const amount = Number(m[1].replace(",", "."));
  const note = (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)).replace(/\s+/g, " ").replace(/^[\s\-–:,]+|[\s\-–:,]+$/g, "");
  return { amount: amount > 0 ? amount : null, note };
}

export function guessArea(note) {
  const n = strip(note);
  if (!n) return null;
  const hit = KEYWORDS.find(([, re]) => re.test(n));
  return hit ? hit[0] : null;
}

/**
 * The budget category that stands for an area: a line made by the finance flow carries the
 * area id; older budgets are matched by name ("Combustível e transporte" ↔ Transporte).
 * For subscriptions, a line named after the service wins ("Netflix").
 */
export function categoryForArea(config, areaId, note = "") {
  const budget = (config && config.budget) || [];
  const area = FINANCE_AREAS.find(a => a.id === areaId);
  if (!area) return null;
  const n = strip(note);
  if (n) {
    const named = budget.find(b => (strip(b.cat).length >= 4 && n.includes(strip(b.cat))) || (n.length >= 4 && strip(b.cat).includes(n)));
    if (named) return named.cat;
  }
  const variable = budget.filter(b => !b.fixed);
  const byArea = variable.find(b => b.area === areaId) || budget.find(b => b.area === areaId);
  if (byArea) return byArea.cat;
  const word = strip(area.category).split(" ")[0];
  const byName = variable.find(b => strip(b.cat).includes(word)) || budget.find(b => strip(b.cat).includes(word));
  return byName ? byName.cat : null;
}

/**
 * Categories ordered by how likely they are for this expense:
 *  - the same description logged before (strongest signal),
 *  - a keyword in the description,
 *  - how often and how recently each category is used, and with similar amounts.
 * Fixed costs go last: they are recorded with "Paguei".
 */
export function rankCategories(tx, config, { note = "", amount = 0, date = todayKey(), type = "out" } = {}) {
  const cfg = config || {};
  const all = type === "in" ? cfg.incomeCategories || ["Salário", "Outro"]
    : type === "invest" ? cfg.investAssets || ["Poupança"]
    : (cfg.budget || []).map(b => b.cat);
  const fixed = new Set((cfg.budget || []).filter(b => b.fixed).map(b => b.cat));
  const score = Object.fromEntries(all.map(c => [c, 0]));
  const since = shiftDay(date, -90);
  const n = strip(note);
  const day = parseDay(date).getDay();
  for (const t of tx) {
    if (t.type !== type || !(t.category in score) || t.date < since || t.date > date) continue;
    const age = (parseDay(date) - parseDay(t.date)) / 86400000;
    const w = Math.pow(0.5, age / 30);
    score[t.category] += w;
    if (parseDay(t.date).getDay() === day) score[t.category] += 0.3 * w;
    if (amount > 0 && Number(t.amount) > 0 && Math.abs(Math.log(Number(t.amount) / amount)) < 0.35) score[t.category] += 0.6 * w;
    if (n && strip(t.note) === n) score[t.category] += 8;
  }
  if (type === "out" && n) {
    const cat = categoryForArea(cfg, guessArea(n), n);
    if (cat && cat in score) score[cat] += 5;
  }
  if (type === "out") for (const c of fixed) score[c] -= 20;
  return all.slice().sort((a, b) => score[b] - score[a] || all.indexOf(a) - all.indexOf(b));
}

/** Amounts used most often in a category (for one-tap chips). */
export function commonAmounts(tx, category, { type = "out", limit = 4, today = todayKey() } = {}) {
  const since = shiftDay(today, -120);
  const count = {};
  for (const t of tx) {
    if (t.type !== type || t.category !== category || t.date < since) continue;
    const a = Math.round(Number(t.amount) * 100) / 100;
    if (a > 0) count[a] = (count[a] || 0) + 1;
  }
  return Object.entries(count).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, limit).map(([a]) => Number(a));
}
