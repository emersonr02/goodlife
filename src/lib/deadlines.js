// Deadlines that cost a lot when missed: documents, the car, health, the home and contracts.
// Each has a date, an optional repetition in months and warnings 60 and 15 days before.
import { parseDay, todayKey } from "./dates.js";

export const KINDS = [
  ["doc", "Documentos"],
  ["car", "Carro"],
  ["health", "Saúde"],
  ["home", "Casa"],
  ["contract", "Contratos"],
  ["other", "Outros"]
];
export const kindLabel = k => (KINDS.find(x => x[0] === k) || KINDS[5])[1];

/** Usual deadlines, to add in one tap. months: how often it repeats (0 = once). */
export const PRESETS = {
  doc: [["Cartão de cidadão", 0], ["Autorização de residência", 0], ["Carta de condução", 0], ["Passaporte", 0], ["Garantia de um aparelho", 0]],
  car: [["Inspeção", 12], ["Seguro do carro", 12], ["Revisão", 12], ["Pneus", 0], ["IUC", 12]],
  health: [["Consulta de rotina", 12], ["Análises", 12], ["Dentista", 6], ["Oftalmologista", 24], ["Vacina", 0]],
  home: [["Limpar os filtros do ar condicionado", 6], ["Revisão da caldeira", 12], ["Limpeza grande", 3], ["Detetor de fumo: pilhas", 12]],
  contract: [["Contrato de arrendamento", 12], ["Internet e telemóvel", 24], ["Luz e gás", 12], ["Seguro de casa", 12]],
  other: []
};

export const DEFAULT_WARN = [60, 15];

/** Days from today to the due date (negative when late). */
export function daysLeft(due, today = todayKey()) {
  return Math.round((parseDay(due) - parseDay(today)) / 86400000);
}

/** late, soon (≤ 15 days), near (≤ the first warning), ok. */
export function statusOf(dl, today = todayKey()) {
  const n = daysLeft(dl.due, today);
  const warn = (dl.warn && dl.warn.length ? dl.warn : DEFAULT_WARN);
  if (n < 0) return { n, level: "late" };
  if (n <= Math.min(15, ...warn)) return { n, level: "soon" };
  if (n <= Math.max(...warn)) return { n, level: "near" };
  return { n, level: "ok" };
}

export function whenText(n) {
  if (n === 0) return "hoje";
  if (n === 1) return "amanhã";
  if (n < 0) return n === -1 ? "passou ontem" : "passou há " + -n + " dias";
  if (n < 45) return "daqui a " + n + " dias";
  const m = Math.round(n / 30.4);
  return m < 18 ? "daqui a " + m + (m === 1 ? " mês" : " meses") : "daqui a " + Math.round(n / 365) + " anos";
}

/** Adds months keeping the day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(day, months) {
  const d = parseDay(day), target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), last));
  return target.getFullYear() + "-" + String(target.getMonth() + 1).padStart(2, "0") + "-" + String(target.getDate()).padStart(2, "0");
}

/**
 * Marking a deadline as done: a repeating one moves to the next date (counted from the day it
 * was done, so a late inspection does not stay late), a one-off one is archived.
 */
export function afterDone(dl, doneOn = todayKey()) {
  const m = Number(dl.months) || 0;
  if (!m) return { done: true, lastDone: doneOn };
  const from = doneOn > dl.due ? doneOn : dl.due;
  return { due: addMonths(from, m), lastDone: doneOn };
}

/** Active deadlines sorted by date. */
export const activeDeadlines = list => (list || []).filter(x => !x.done && x.due).sort((a, b) => a.due.localeCompare(b.due));

/** The ones to show on Hoje: late or within their last warning. */
export function dueSoon(list, today = todayKey()) {
  return activeDeadlines(list).map(x => ({ ...x, st: statusOf(x, today) })).filter(x => x.st.level === "late" || x.st.level === "soon");
}

/**
 * Warning notifications: at 9:30 on each warning day and on the day itself, for the next year.
 * [{ key, date, title, body }]
 */
export function deadlineWarnings(list, today = todayKey()) {
  const out = [];
  for (const x of activeDeadlines(list)) {
    const warn = x.warn && x.warn.length ? x.warn : DEFAULT_WARN;
    for (const w of [...warn, 0]) {
      const n = daysLeft(x.due, today) - w;
      if (n < 0 || n > 366) continue;
      const day = new Date(parseDay(today).getTime() + n * 86400000);
      out.push({ key: x.id + ":" + w, date: day, title: w ? x.title + ": faltam " + w + " dias" : x.title + ": é hoje", body: w ? "Prazo a " + parseDay(x.due).toLocaleDateString("pt-PT", { day: "numeric", month: "long" }) + ". Trata já para não ficar para a última." : "Depois de tratares, marca como feito na Avida." });
    }
  }
  return out.sort((a, b) => a.date - b.date);
}
