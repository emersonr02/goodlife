import { parseWord, languagesOf } from "./language.js";
import { rankCategories } from "./quickLog.js";
import { money, numH } from "./format.js";
// Natural-language quick add in European Portuguese. One sentence in, one action out:
//   "amanhã às 15h dentista"        -> event (task with a time) tomorrow 15:00
//   "ligar ao banco sexta"          -> task due on Friday
//   "gastei 12,50 no almoço"        -> expense 12.50, note "almoço"
//   "recebi 50 do Rui"              -> income
//   "pesei 76,2" / "dormi 7h30"     -> weigh-in / sleep
//   "bebi 500 ml" / "2 copos de água" -> water
//   "comi 150 g de frango"          -> food search "frango", 150 g
// Pure and synchronous, so it can preview the result while the person types.
import { dayKey, pad, parseDay, shiftDay, todayKey, MONTHS, WEEKDAYS_LONG } from "./dates.js";

const strip = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const num = s => Number(String(s).replace(",", "."));
const WD = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const MONTHS_N = MONTHS.map(strip);
const NUMWORDS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };

/**
 * Works on an accent-free lower-case copy (`t`) and blanks out what it understands, so the
 * leftover text becomes the title. Positions are the same in both strings because stripping
 * accents keeps one character per character for Portuguese text.
 */
function takeAll(state, re, fn) {
  state.t = state.t.replace(re, (...m) => {
    const out = fn(...m);
    if (out === false) return m[0];
    return " ".repeat(m[0].length);
  });
}

function nextWeekday(from, wd, forceNext) {
  const d = parseDay(from);
  let diff = (wd - d.getDay() + 7) % 7;
  if (diff === 0 && forceNext) diff = 7;
  return shiftDay(from, diff);
}

function parseDate(state, today) {
  let date = null;
  const set = v => { if (!date) date = v; return true };
  takeAll(state, /\bdepois de amanha\b/g, () => set(shiftDay(today, 2)));
  takeAll(state, /\bamanha\b/g, () => set(shiftDay(today, 1)));
  takeAll(state, /\bhoje\b/g, () => set(today));
  takeAll(state, /\bontem\b/g, () => set(shiftDay(today, -1)));
  takeAll(state, /\bdaqui a (\d+|um|uma|dois|duas|tres) (dias?|semanas?|meses|mes)\b/g, (_, n, u) => {
    const k = NUMWORDS[n] || Number(n);
    if (u.startsWith("dia")) return set(shiftDay(today, k));
    if (u.startsWith("semana")) return set(shiftDay(today, 7 * k));
    const d = parseDay(today); d.setMonth(d.getMonth() + k); return set(dayKey(d));
  });
  takeAll(state, /\b(?:para a|na) (?:proxima )?semana(?: que vem)?\b|\bsemana que vem\b/g, () => set(nextWeekday(today, 1, true)));
  takeAll(state, /\b(\d{1,2}) de (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de (\d{4}))?\b/g, (_, d, m, y) => {
    const year = y ? Number(y) : Number(today.slice(0, 4));
    let k = year + "-" + pad(MONTHS_N.indexOf(m) + 1) + "-" + pad(Number(d));
    if (!y && k < today) k = (year + 1) + k.slice(4);
    return set(k);
  });
  takeAll(state, /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g, (_, d, m, y) => {
    if (Number(m) < 1 || Number(m) > 12 || Number(d) < 1 || Number(d) > 31) return false;
    let year = y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : Number(today.slice(0, 4));
    let k = year + "-" + pad(Number(m)) + "-" + pad(Number(d));
    if (!y && k < today) k = (year + 1) + k.slice(4);
    return set(k);
  });
  takeAll(state, /\b(?:no |ao )?dia (\d{1,2})\b/g, (_, d) => {
    const n = Number(d);
    if (n < 1 || n > 31) return false;
    let k = today.slice(0, 8) + pad(n);
    if (k < today) { const x = parseDay(today.slice(0, 8) + "01"); x.setMonth(x.getMonth() + 1); k = dayKey(x).slice(0, 8) + pad(n) }
    return set(k);
  });
  takeAll(state, /\b(?:n[oa] |esta |este |proxim[oa] |na proxima |no proximo )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?\b/g, (m, w) => set(nextWeekday(today, WD.indexOf(w), /proxim/.test(m))));
  return date;
}

function parseTime(state) {
  let time = null, approx = false;
  const set = (h, m) => { if (time) return true; if (h > 23 || m > 59) return false; time = pad(h) + ":" + pad(m); return true };
  takeAll(state, /\bao meio[- ]dia(?: e meia)?\b|\bmeio[- ]dia(?: e meia)?\b/g, m => set(12, /meia$/.test(m) ? 30 : 0));
  takeAll(state, /\b(?:a )?meia[- ]noite\b/g, () => set(0, 0));
  takeAll(state, /\b(?:as |a |pelas )?(\d{1,2})[:h](\d{2})\b/g, (_, h, m) => set(Number(h), Number(m)));
  takeAll(state, /\b(?:as |a |pelas )?(\d{1,2}) ?h(?:oras)?( e meia)?\b(?! ?de sono)/g, (_, h, half) => set(Number(h), half ? 30 : 0));
  takeAll(state, /\b(?:as |pelas )(\d{1,2})( e meia)?(?: da (manha|tarde|noite))?\b/g, (_, h, half, p) => {
    let H = Number(h);
    if ((p === "tarde" || p === "noite") && H < 12) H += 12;
    else if (!p && H >= 1 && H <= 7) H += 12; // "às 3" in a to-do almost always means the afternoon
    return set(H, half ? 30 : 0);
  });
  takeAll(state, /\b(\d{1,2}) da (manha|tarde|noite)\b/g, (_, h, p) => { let H = Number(h); if (p !== "manha" && H < 12) H += 12; return set(H, 0) });
  if (!time) {
    takeAll(state, /\b(?:de|pela|a) (manha|tarde|noite)\b|\bao (fim do dia|almoco|jantar)\b/g, (_, p, q) => {
      approx = true;
      return set(...({ manha: [9, 0], tarde: [15, 0], noite: [20, 0], "fim do dia": [18, 0], almoco: [13, 0], jantar: [20, 0] })[p || q]);
    });
  }
  return { time, approx };
}

function parseDuration(state) {
  let minutes = null;
  takeAll(state, /\b(?:durante |por |com )?(\d+(?:[.,]\d+)?) ?(minutos|min|m)\b/g, (_, n) => { if (minutes) return false; minutes = Math.round(num(n)); return true });
  takeAll(state, /\b(?:durante|por) (\d+(?:[.,]\d+)?|uma|duas) ?(horas?|h)\b/g, (_, n) => { if (minutes) return false; minutes = Math.round((NUMWORDS[n] || num(n)) * 60); return true });
  takeAll(state, /\b(?:durante|por) (meia hora|uma hora e meia|hora e meia)\b/g, (_, w) => { if (minutes) return false; minutes = w === "meia hora" ? 30 : 90; return true });
  return minutes;
}

function parseRepeat(state) {
  let repeat = null;
  takeAll(state, /\b(todos os dias|diariamente|cada dia)\b/g, () => { repeat = "daily"; return true });
  takeAll(state, /\b(dias uteis|de segunda a sexta)\b/g, () => { repeat = repeat || "weekdays"; return true });
  takeAll(state, /\b(todas as semanas|semanalmente|todas as (?:segundas|tercas|quartas|quintas|sextas)|todos os (?:sabados|domingos)|(?:as|aos) (?:segundas|tercas|quartas|quintas|sextas|sabados|domingos))\b/g, () => { repeat = repeat || "weekly"; return true });
  takeAll(state, /\b(todos os meses|mensalmente|cada mes)\b/g, () => { repeat = repeat || "monthly"; return true });
  return repeat;
}

/** Leftover words, without filler, with the original accents and case restored. */
function leftover(state, original) {
  let out = "";
  for (let i = 0; i < original.length; i++) out += state.t[i] === " " && original[i] !== " " ? " " : original[i];
  return out
    .replace(/^\s*(lembra(?:-me|r-me)?|lembrete|nao esquecer|não esquecer|tenho|tenho de|tenho que|marcar|agendar|preciso de|fazer)\b(\s+(de|que|o|a))?/i, "")
    .replace(/\s+(no|na|nos|nas|em|de|do|da|ao|à|a|o|com|para|pelas|às|as)\s*$/i, "")
    .replace(/^\s*(no|na|em|de|do|da|ao|à|a|o|com|para)\s+/i, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[\s,.;:–-]+$/g, "")
    .trim();
}
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function parseCommand(text, now = new Date()) {
  const original = String(text || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!original) return null;
  const today = dayKey(now);
  const state = { t: strip(original) };
  const t0 = state.t;

  // ---- a word to learn: "kitchen = cozinha" (any language being learned) ----
  const word = parseWord(original);
  if (word) return { kind: "word", ...word, summary: "Palavra: " + word.front };

  // ---- logs with a clear verb ----
  let m = t0.match(/^(?:pesei|peso|pesagem|pesava)\s*(?:de\s*)?(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg|quilos)?\s*$/);
  if (m) return { kind: "weight", kg: num(m[1]), date: today, summary: "Peso: " + m[1].replace(".", ",") + " kg" };
  m = t0.match(/^dormi\s*(?:umas?\s*)?(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:h|horas)?(?:\s*e\s*(meia|\d{1,2})\s*(?:m|min|minutos)?)?\s*(?:h)?\s*$/) || t0.match(/^dormi\s*(\d{1,2})h(\d{2})\s*$/);
  if (m) {
    const extra = m[2] === "meia" ? 0.5 : m[2] ? Number(m[2]) / 60 : 0;
    const hours = Math.round((num(m[1]) + extra) * 4) / 4;
    return { kind: "sleep", hours, date: today, summary: "Sono: " + String(hours).replace(".", ",") + " h" };
  }
  m = t0.match(/^(?:bebi\s*)?(\d+(?:[.,]\d+)?)\s*(ml|l|litros?|copos?|garrafas?)(?:\s*de\s*agua)?\s*$/) || t0.match(/^(?:bebi\s*)?(um|uma|dois|duas|tres|quatro|cinco)\s*(copos?|garrafas?)(?:\s*de\s*agua)?\s*$/);
  if (m && (/agua|bebi/.test(t0) || /ml|l$|litro/.test(m[2]))) {
    const n = NUMWORDS[m[1]] || num(m[1]);
    const ml = /^ml/.test(m[2]) ? n : /^l/.test(m[2]) ? n * 1000 : /^copo/.test(m[2]) ? n * 250 : n * 500;
    return { kind: "water", ml: Math.round(ml), date: today, summary: "Água: " + Math.round(ml) + " ml" };
  }
  m = t0.match(/^(?:comi|almocei|jantei|lanchei|tomei|pequeno[- ]almoco:?)\s+(.*)$/);
  if (m && !/\d+(?:[.,]\d+)?\s*(?:€|eur)/.test(t0)) {
    const rest = m[1];
    const g = rest.match(/^(\d+(?:[.,]\d+)?)\s*(g|gr|gramas|kg)\s*(?:de\s*)?(.*)$/);
    if (g) return { kind: "food", grams: Math.round(num(g[1]) * (g[2] === "kg" ? 1000 : 1)), query: original.slice(original.length - g[3].length).trim(), date: today, summary: "Comida: " + g[1] + " " + g[2] + " de " + g[3] };
    const c = rest.match(/^(\d+|um|uma|dois|duas|tres|quatro|cinco|seis)\s+(.*)$/);
    if (c) return { kind: "food", count: NUMWORDS[c[1]] || Number(c[1]), query: original.slice(original.length - c[2].length).trim(), date: today, summary: "Comida: " + c[1] + " " + c[2] };
    return { kind: "food", query: original.slice(original.length - rest.length).trim(), date: today, summary: "Comida: " + rest };
  }

  // ---- money ----
  const money = t0.match(/(?:^|\s)(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur(?:os)?)(?=\s|$)|(?:€)\s*(\d+(?:[.,]\d{1,2})?)/) ||
    (/^(gastei|paguei|comprei|custou|recebi|ganhei)\b/.test(t0) ? t0.match(/(?:^|\s)(\d+(?:[.,]\d{1,2})?)(?=\s|$)/) : null);
  if (money) {
    const amount = num(money[1] || money[2]);
    const income = /^(recebi|ganhei)\b|\bsalario\b|\breembolso\b/.test(t0);
    state.t = state.t.replace(money[0], " ".repeat(money[0].length));
    takeAll(state, /^(gastei|paguei|comprei|custou|recebi|ganhei)\b/g, () => true);
    const date = parseDate(state, today) || today;
    const note = leftover(state, original).replace(/^(em|no|na|nos|nas|do|da|de|ao|à|a)\s+/i, "");
    return { kind: income ? "income" : "expense", amount, note, date, summary: (income ? "Entrada" : "Gasto") + ": " + String(amount).replace(".", ",") + " €" + (note ? " em " + note : "") + (date !== today ? ", " + labelDay(date, today) : "") };
  }

  // ---- task or event ----
  const repeat = parseRepeat(state);
  const date = parseDate(state, today);
  const { time, approx } = parseTime(state);
  const minutes = parseDuration(state);
  const title = cap(leftover(state, original)) || "Sem título";
  const due = date || (time ? (time < pad(now.getHours()) + ":" + pad(now.getMinutes()) ? shiftDay(today, 1) : today) : null);
  const out = { kind: time && !approx ? "event" : "task", title, due, time, minutes: minutes || (time && !approx ? 60 : null), repeat: repeat || "none" };
  out.summary = (out.kind === "event" ? "Evento" : "Tarefa") + ": " + title + (due ? ", " + labelDay(due, today) : "") + (time ? " às " + time : "") + (minutes ? " (" + minutes + " min)" : "") + (repeat ? ", repete" : "");
  return out;
}

export function labelDay(k, today = todayKey()) {
  if (k === today) return "hoje";
  if (k === shiftDay(today, 1)) return "amanhã";
  if (k === shiftDay(today, -1)) return "ontem";
  const d = parseDay(k);
  const diff = Math.round((d - parseDay(today)) / 86400000);
  if (diff > 0 && diff < 7) return WEEKDAYS_LONG[d.getDay()].toLowerCase();
  return d.getDate() + " de " + MONTHS[d.getMonth()];
}

/** What will be saved, in words, with the category already chosen for money. */
export function describe(p, d) {
  if (!p) return null;
  if (p.kind === "expense" || p.kind === "income") {
    const type = p.kind === "income" ? "in" : "out";
    const cat = rankCategories(d.tx, d.config, { note: p.note, amount: p.amount, date: p.date, type })[0];
    return { ...p, category: cat, text: (p.kind === "income" ? "Entrada de " : "Gasto de ") + money(p.amount) + (cat ? " em " + cat : "") + (p.note ? " (" + p.note + ")" : "") + (p.date !== todayKey() ? ", " + labelDay(p.date) : "") };
  }
  if (p.kind === "task" || p.kind === "event") return { ...p, text: p.title + (p.due ? ", " + labelDay(p.due) : "") + (p.time ? " às " + p.time : "") + (p.minutes && p.kind === "event" ? " (" + p.minutes + " min)" : "") + (p.repeat !== "none" ? ", repete" : "") };
  if (p.kind === "weight") return { ...p, text: "Peso de hoje: " + String(p.kg).replace(".", ",") + " kg" };
  if (p.kind === "sleep") return { ...p, text: "Sono desta noite: " + numH(p.hours) + " h" };
  if (p.kind === "water") return { ...p, text: "Água: +" + p.ml + " ml" };
  if (p.kind === "word") {
    const langs = languagesOf(d && d.config);
    const lang = langs.find(l => l.id === (typeof localStorage !== "undefined" && localStorage.getItem("goodlife-lang"))) || langs[0];
    return { ...p, lang, text: "Palavra de " + lang.name.toLowerCase() + ": " + p.front + " = " + p.back };
  }
  if (p.kind === "food") return { ...p, text: "Procurar " + p.query + (p.grams ? " (" + p.grams + " g)" : p.count ? " (" + p.count + ")" : "") };
  return null;
}
