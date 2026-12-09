// Contas do mês: every fixed cost in one place, with its state in the current money cycle.
// A bill paid by direct debit is assumed paid on its day (one movement, written once).
import { moneyCycle, daysIn, todayKey } from "./dates.js";
import { budgetAmount, debtStatus } from "./finance.js";
import { round2 } from "./format.js";
import { iucEstimate, iucSchedule } from "./iuc.js";

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export const billSlug = s => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

/** The date of a pay day inside the cycle (the cycle can span two calendar months). */
export function dueInCycle(payDay, cycle) {
  if (!payDay) return null;
  for (const mk of [cycle.start.slice(0, 7), cycle.end.slice(0, 7)]) {
    const k = mk + "-" + String(Math.min(Number(payDay), daysIn(mk))).padStart(2, "0");
    if (k >= cycle.start && k <= cycle.end) return k;
  }
  return null;
}

/**
 * The fixed lines of the budget with their state:
 * paid (a movement in the cycle), auto (direct debit, due later), late, today, soon (≤ 7 days),
 * later, or open (no pay day and not paid yet). Paid-off debts are left out.
 */
export function billsOf(config, tx = [], debts = [], today = todayKey()) {
  const cycle = moneyCycle(config, today);
  const inCycle = tx.filter(t => t.type === "out" && t.date >= cycle.start && t.date <= cycle.end);
  return ((config && config.budget) || []).filter(b => b.fixed).map(b => {
    const debt = (debts || []).find(x => !x.closed && x.category === b.cat) || null;
    if (debt && debtStatus(debt, tx).done) return null;
    const paid = inCycle.filter(t => t.category === b.cat);
    const due = dueInCycle(b.payDay, cycle);
    let state = "open";
    if (paid.length) state = "paid";
    else if (due && b.auto) state = due <= today ? "late" : "auto";
    else if (due) {
      const days = Math.round((new Date(due + "T12:00") - new Date(today + "T12:00")) / 864e5);
      state = days < 0 ? "late" : days === 0 ? "today" : days <= 7 ? "soon" : "later";
    }
    return { cat: b.cat, amount: budgetAmount(b), payDay: b.payDay ? Number(b.payDay) : null, due, auto: !!b.auto, state, paid, debtId: debt ? debt.id : null, line: b };
  }).filter(Boolean).concat(iucInCycle(config, cycle).map(l => {
    const paid = inCycle.filter(t => t.category === "IUC");
    const daysTo = Math.round((new Date(l.due + "T12:00") - new Date(today + "T12:00")) / 864e5);
    // the deadline is the end of the month: from the 1st of that month it is "this week" territory
    const state = paid.length ? "paid" : daysTo < 0 ? "late" : daysTo <= 7 ? "soon" : l.due.slice(0, 7) === today.slice(0, 7) ? "month" : "later";
    return { cat: "IUC", amount: l.amount, payDay: null, due: l.due, auto: false, state, paid, debtId: null, line: { cat: "IUC", amount: l.amount, fixed: true }, iuc: true };
  })).sort((a, b) => (a.state === "paid") - (b.state === "paid") || (a.due || "9").localeCompare(b.due || "9"));
}

/** The movement that records a bill as paid (your part and the total when shared). */
export function billTx(bill, date, note = "") {
  const b = bill.line || {};
  const t = { type: "out", date, month: date.slice(0, 7), category: bill.cat, amount: bill.amount, note, fixedAuto: true };
  if (b.splitBy > 1) { t.splitBy = b.splitBy; t.totalAmount = round2(Number(b.sharedTotal) || bill.amount * b.splitBy) }
  if (bill.debtId) t.debtId = bill.debtId;
  return t;
}

/**
 * Direct debits whose day has come and that have no movement yet: [[docId, tx]].
 * The id depends on the bill and the date, so running this twice never pays twice.
 */
export function dueDirectDebits(config, tx, debts, today = todayKey()) {
  return billsOf(config, tx, debts, today)
    .filter(b => b.auto && b.due && b.due <= today && b.state !== "paid")
    .map(b => ["auto-" + billSlug(b.cat) + "-" + b.due, { ...billTx(b, b.due, "débito direto"), source: "assumido" }]);
}

const STOP = new Set(["pagar", "paga", "pago", "conta", "contas", "mensal", "prestacao", "prestacoes", "do", "da", "de", "dos", "das", "o", "a", "e", "em", "no", "na", "com"]);
const words = s => norm(s).replace(/\([^)]*\)/g, " ").split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !STOP.has(w));

/**
 * The bill a task is really about ("Pagar a prestação do terreno" -> "Prestação do terreno"),
 * so the same payment is not reminded twice.
 */
export function billForTask(task, config) {
  const t = norm(task && task.title);
  if (!/\bpag|prestac|renda|fatura|factura|seguro|mensalidade/.test(t)) return null;
  const tw = new Set(words(t));
  let best = null, score = 0;
  for (const b of ((config && config.budget) || []).filter(x => x.fixed)) {
    const hit = words(b.cat).filter(w => tw.has(w)).length;
    if (hit > score) { best = b; score = hit }
  }
  return best;
}

/** IUC instalments of the car that fall in the cycle, as bill lines. */
export function iucInCycle(config, cycle) {
  const car = config && config.car;
  if (!car) return [];
  const est = iucEstimate(car);
  if (!est || est.error || !(est.total > 0)) return [];
  const regMonth = Number(String(car.firstReg).slice(5, 7));
  const years = [...new Set([cycle.start.slice(0, 4), cycle.end.slice(0, 4)].map(Number))];
  return years.flatMap(y => iucSchedule(est.total, y, regMonth).map(p => ({ ...p, year: y })))
    .filter(p => p.deadline >= cycle.start && p.deadline.slice(0, 7) <= cycle.end.slice(0, 7))
    .map(p => ({ cat: "IUC", amount: p.amount, fixed: true, due: p.deadline, iuc: true, estimate: est }));
}
