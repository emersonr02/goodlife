import { round2, toNum } from "./format.js";

export const TYPE_LABEL = { out: "Saída", in: "Entrada", invest: "Investimento" };

/** Monthly amount of a budget line; shared lines store the household total and split it. */
export function budgetAmount(b) {
  return b.splitBy ? round2(toNum(b.sharedTotal) / b.splitBy) : toNum(b.amount);
}

export function sums(tx) {
  const s = { in: 0, out: 0, invest: 0, byCat: {}, byAsset: {} };
  for (const t of tx) {
    // a withdrawal from an investment counts down
    const a = (t.type === "invest" && t.withdraw ? -1 : 1) * (Number(t.amount) || 0);
    s[t.type] = (s[t.type] || 0) + a;
    if (t.type === "out") s.byCat[t.category] = (s.byCat[t.category] || 0) + a;
    if (t.type === "invest") s.byAsset[t.category] = (s.byAsset[t.category] || 0) + a;
  }
  return s;
}

export function budgetClass(spent, limit) {
  if (!limit) return spent ? "bad" : "";
  const r = spent / limit;
  return r > 1 ? "bad" : r >= 0.8 ? "warn" : "";
}

export function categoriesFor(config, type) {
  const c = config || {};
  if (type === "in") return c.incomeCategories || ["Salário", "Outro"];
  if (type === "invest") return c.investAssets || ["Poupança"];
  return (c.budget || []).map(b => b.cat);
}

export const fixedCats = config => new Set(((config && config.budget) || []).filter(b => b.fixed).map(b => b.cat));

export const wishSaved = w => (w.deposits || []).reduce((a, d) => a + (Number(d.amount) || 0), 0);

/**
 * Fixed budget lines with no "out" movement yet in the given month's transactions.
 * With `debts` (and every transaction in `tx`), lines of debts already paid off are left out.
 */
export function missingFixed(config, monthTx, { debts = [], tx = monthTx } = {}) {
  return ((config && config.budget) || []).filter(b => {
    if (!b.fixed || monthTx.some(t => t.type === "out" && t.category === b.cat)) return false;
    const debt = (debts || []).find(x => !x.closed && x.category === b.cat);
    return !(debt && debtStatus(debt, tx).done);
  });
}

/** Debt progress from its own fields and the payments recorded against it. */
export function debtStatus(debt, tx) {
  const paid = tx.filter(t => t.debtId === debt.id);
  const paidCount = (Number(debt.paidBefore) || 0) + paid.length;
  const total = Number(debt.installments) || 0;
  const left = Math.max(0, total - paidCount);
  return { paidCount, total, left, done: total > 0 && left === 0 };
}

/**
 * A wishlist item with a date ("quero até julho"): how much to set aside per week and per
 * month from now, and whether the monthly amount already chosen gets there in time.
 * { remain, weeks, perWeek, perMonth, onTrack } or null without a date.
 */
export function wishPlan(w, today) {
  if (!w || !w.by) return null;
  const price = Number(w.price) || 0;
  const remain = Math.max(0, price - wishSaved(w));
  const by = String(w.by).length === 7 ? w.by + "-28" : w.by;
  const days = Math.max(1, Math.round((new Date(by + "T12:00") - new Date(today + "T12:00")) / 864e5));
  const weeks = Math.max(1, Math.ceil(days / 7));
  const months = Math.max(1, days / 30.44);
  const perMonth = Math.round((remain / months) * 100) / 100;
  const m = Number(w.monthly) || 0;
  return { remain, weeks, perWeek: Math.round((remain / weeks) * 100) / 100, perMonth, onTrack: remain <= 0 || (m > 0 && m >= perMonth - 0.01), late: days <= 1 && remain > 0 };
}
