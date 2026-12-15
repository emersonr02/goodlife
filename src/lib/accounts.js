// Real money, not just the month's plan: the current account and the reserve, each from a
// starting balance the person types once, then moved by every record. What a cycle leaves
// (or lacks) carries into the next one through the current account; a surplus can go to the
// reserve and a deficit can be covered from it ("Tirar da reserva" = an investment record
// marked as a withdrawal).
import { moneyCycle, shiftDay, todayKey } from "./dates.js";
import { budgetAmount } from "./finance.js";
import { expectedIncome } from "./forecast.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round(v * 100) / 100;

/** An investment record counts up, a withdrawal from it counts down. */
export const signedInvest = t => (t.withdraw ? -1 : 1) * n(t.amount);

export function accountsOf(config) {
  const a = (config && config.accounts) || {};
  const assets = (config && config.investAssets) || ["Fundo de emergência"];
  return {
    checking: { start: n(a.checking && a.checking.start), startDate: (a.checking && a.checking.startDate) || "", startAt: (a.checking && a.checking.startAt) || "" },
    reserve: {
      start: n(a.reserve && a.reserve.start), startDate: (a.reserve && a.reserve.startDate) || "", startAt: (a.reserve && a.reserve.startAt) || "",
      asset: (a.reserve && a.reserve.asset) || assets[0] || "Fundo de emergência",
      goalMonths: a.reserve && a.reserve.goalMonths !== undefined ? n(a.reserve.goalMonths) : 3
    },
    configured: !!(a.checking && a.checking.startDate)
  };
}

/** What a month costs by the budget (fixed and day-to-day), for the reserve goal. */
export const monthlyCost = config => r2(((config && config.budget) || []).reduce((s, b) => s + budgetAmount(b), 0));

/**
 * Whether a record moves a balance typed on `date` at the moment `at`: records of later days do,
 * and records of that same day only when made after the balance was typed (it already held them).
 */
const after = (t, date, at) => t.date > date || (t.date === date && (!at || (t.createdAt && t.createdAt > at)));

/** Balances at the end of `upTo` (inclusive). */
export function balances(config, tx, upTo = todayKey()) {
  const acc = accountsOf(config);
  let checking = acc.checking.start, reserve = acc.reserve.start, other = 0;
  for (const t of tx || []) {
    if (!t.date || t.date > upTo) continue;
    if (acc.checking.startDate && after(t, acc.checking.startDate, acc.checking.startAt)) {
      if (t.type === "in") checking += n(t.amount);
      else if (t.type === "out") checking -= n(t.amount);
      else if (t.type === "invest") checking -= signedInvest(t);
    }
    if (t.type === "invest") {
      if (t.category === acc.reserve.asset) { if (!acc.reserve.startDate || after(t, acc.reserve.startDate, acc.reserve.startAt)) reserve += signedInvest(t) }
      else other += signedInvest(t);
    }
  }
  const goal = r2(acc.reserve.goalMonths * monthlyCost(config));
  return { configured: acc.configured, checking: r2(checking), reserve: r2(reserve), other: r2(other), asset: acc.reserve.asset, goal, goalMonths: acc.reserve.goalMonths };
}

/** What the current account held when this cycle began (null before the starting date). */
export function carriedInto(config, tx, cycle) {
  const acc = accountsOf(config);
  if (!acc.configured || acc.checking.startDate >= cycle.start) return null;
  return balances(config, tx, shiftDay(cycle.start, -1)).checking;
}

/** The result of one cycle: what came in, less what went out and what was put aside. */
export function cycleResult(tx, cycle) {
  let v = 0;
  for (const t of tx || []) {
    if (!t.date || t.date < cycle.start || t.date > cycle.end) continue;
    if (t.type === "in") v += n(t.amount); else if (t.type === "out") v -= n(t.amount); else if (t.type === "invest") v -= signedInvest(t);
  }
  return r2(v);
}

/**
 * In the first days of a new cycle: what the last one left, and the suggested move
 * (a surplus to the reserve, a deficit covered from it). Null when there is nothing to decide.
 */
export function closeLastCycle(config, tx, today = todayKey()) {
  const now = moneyCycle(config || {}, today);
  if (now.day > 7) return null;
  const last = moneyCycle(config || {}, shiftDay(now.start, -1));
  const hasRecords = (tx || []).some(t => t.date >= last.start && t.date <= last.end);
  if (!hasRecords) return null;
  const result = cycleResult(tx, last);
  if (Math.abs(result) < 1) return null;
  const b = balances(config, tx, today);
  return { cycle: last, result, reserve: b.reserve, asset: b.asset, cover: result < 0 ? r2(Math.min(-result, Math.max(0, b.reserve))) : 0 };
}

/**
 * The salary as a record, when the person asked for it to be written on its own: on the pay day
 * (or the first visit after), once per cycle, with the expected amount. Null when not due.
 */
export function dueSalary(config, tx, today = todayKey()) {
  const cfg = config || {};
  if (!cfg.autoSalary || !cfg.salaryDay) return null;
  const cycle = moneyCycle(cfg, today);
  if (!cycle.salary) return null;
  if ((tx || []).some(t => t.type === "in" && t.date >= cycle.start && t.date <= cycle.end)) return null;
  const inc = expectedIncome(cfg, cycle.startMonth);
  if (!(inc.total > 0)) return null;
  const category = (cfg.incomeCategories || ["Salário"])[0];
  return ["salary-" + cycle.start, { type: "in", date: cycle.start, month: cycle.start.slice(0, 7), category, amount: r2(inc.total), note: "registrado sozinho no dia do salário", auto: true }];
}
