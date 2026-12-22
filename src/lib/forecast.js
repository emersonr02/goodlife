// Month forecast and payment reminders: what is still to pay, what should be left at the end.
import { daysIn, pad, todayKey, moneyCycle } from "./dates.js";
import { iucInCycle } from "./bills.js";
import { budgetAmount, debtStatus, fixedCats } from "./finance.js";
import { round2 } from "./format.js";

const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

/** A fixed line whose debt is fully paid: nothing more to pay on it. */
function paidOff(line, debts = [], tx = []) {
  const d = (debts || []).find(x => !x.closed && x.category === line.cat);
  return !!d && debtStatus(d, tx).done;
}

/** Debt linked to a budget line (same category), if it is still running. */
export function debtForLine(line, debts = [], tx = []) {
  const d = debts.find(x => !x.closed && x.category === line.cat);
  if (!d) return null;
  return debtStatus(d, tx).done ? null : d;
}

/**
 * Fixed payments with a pay day that are not registered this month yet, from `ahead` days
 * before the pay day onwards. Each one can be confirmed with a single "Paguei".
 */
export function duePayments(config, tx, debts = [], today = todayKey(), ahead = 3) {
  const month = today.slice(0, 7);
  const day = Number(today.slice(8, 10));
  const dim = daysIn(month);
  const paid = new Set(tx.filter(t => t.month === month && t.type === "out").map(t => t.category));
  const out = [];
  for (const b of (config && config.budget) || []) {
    if (!b.fixed || !b.payDay || paid.has(b.cat)) continue;
    const payDay = Math.min(Number(b.payDay), dim);
    // paid early, in the same money cycle (the rent of the 1st paid on 29 December), like in Contas
    const cycle = moneyCycle(config, month + "-" + pad(payDay));
    if (tx.some(t => t.type === "out" && t.category === b.cat && t.date >= cycle.start && t.date <= cycle.end)) continue;
    if (payDay - day > ahead) continue;
    if (b.auto) continue; // direct debit: paid on its own (see bills.js)
    const linked = debts.find(x => !x.closed && x.category === b.cat) || null;
    if (linked && debtStatus(linked, tx).done) continue;
    const due = {
      cat: b.cat, amount: budgetAmount(b), payDay, dueDate: month + "-" + pad(payDay),
      overdue: day > payDay, today: day === payDay, inDays: Math.max(0, payDay - day),
      debtId: linked ? linked.id : null
    };
    if (b.splitBy > 1) { due.splitBy = b.splitBy; due.totalAmount = round2(Number(b.sharedTotal) || due.amount * b.splitBy) }
    out.push(due);
  }
  return out.sort((a, b) => a.payDay - b.payDay);
}

/** The transaction a "Paguei" button records. */
export function paymentTx(due, today = todayKey()) {
  const t = { type: "out", date: today, month: today.slice(0, 7), category: due.cat, amount: due.amount, note: "" };
  if (due.debtId) t.debtId = due.debtId;
  // A shared cost is recorded like the fixed costs posted from Finanças: your part, and the total.
  if (due.splitBy > 1) { t.splitBy = due.splitBy; t.totalAmount = due.totalAmount }
  return t;
}

/** Income expected for a month: salary plus the extra payments of that month (13.º, férias…). */
export function expectedIncome(config, month) {
  const m = Number(month.slice(5, 7));
  const extras = ((config && config.extraIncome) || []).filter(e => Number(e.month) === m && Number(e.amount) > 0);
  return { salary: Number(config && config.monthlyIncome) || 0, extras, total: (Number(config && config.monthlyIncome) || 0) + sum(extras, e => e.amount) };
}

/**
 * Forecast to the end of the money cycle (salary to salary, or the calendar month).
 * Variable spending is projected with a blend of the real daily rate and the budgeted one,
 * trusting the real rate more as the cycle goes on (day 3 says little, day 25 says a lot).
 * With the debts, the line of a debt already paid off is no longer counted as still to pay.
 */
export function monthForecast(config, tx, today = todayKey(), debts = []) {
  const cfg = config || {};
  const cycle = moneyCycle(cfg, today);
  const month = cycle.startMonth;
  const day = cycle.day;
  const dim = cycle.days;
  const monthTx = tx.filter(t => t.date >= cycle.start && t.date <= cycle.end);
  const fixed = fixedCats(cfg);
  const budget = (cfg.budget || []).filter(b => !b.fixed || !paidOff(b, debts, tx));

  // the salary that opens the cycle (and the extras paid with it)
  const inc = expectedIncome(cfg, month);
  const received = sum(monthTx.filter(t => t.type === "in"), t => t.amount);
  const income = Math.max(inc.total, received);

  const fixedTotal = sum(budget.filter(b => b.fixed), budgetAmount);
  const fixedPaid = sum(monthTx.filter(t => t.type === "out" && fixed.has(t.category)), t => t.amount);
  const fixedLeftLines = budget.filter(b => b.fixed && !monthTx.some(t => t.type === "out" && t.category === b.cat));
  // the car's IUC, when an instalment falls in this cycle and is not paid yet
  const iuc = iucInCycle(cfg, cycle);
  const iucPaid = monthTx.some(t => t.type === "out" && t.category === "IUC");
  const iucDue = iucPaid ? 0 : sum(iuc, l => l.amount);
  const fixedLeft = sum(fixedLeftLines, budgetAmount) + iucDue;

  const varBudget = sum(budget.filter(b => !b.fixed), budgetAmount);
  const varSpent = sum(monthTx.filter(t => t.type === "out" && !fixed.has(t.category)), t => t.amount);
  const actualRate = day > 0 ? varSpent / day : 0;
  const budgetRate = varBudget / dim;
  const trust = Math.min(1, day / dim);
  const rate = trust * actualRate + (1 - trust) * budgetRate;
  const varProjected = round2(varSpent + rate * (dim - day));

  const invested = sum(monthTx.filter(t => t.type === "invest"), t => (t.withdraw ? -1 : 1) * (Number(t.amount) || 0));
  const outSoFar = sum(monthTx.filter(t => t.type === "out"), t => t.amount);
  const free = round2(income - (fixedPaid + fixedLeft) - varProjected);
  const savingsTarget = Number(cfg.savingsTarget) || 0;
  const status = free < 0 ? "over" : free < savingsTarget ? "tight" : "ok";
  return {
    month, day, dim, cycle,
    income: round2(income), incomeExpected: round2(inc.total), incomeReceived: round2(received), extras: inc.extras,
    fixedTotal: round2(fixedTotal), fixedPaid: round2(fixedPaid), fixedLeft: round2(fixedLeft), fixedLeftLines,
    varBudget: round2(varBudget), varSpent: round2(varSpent), varProjected,
    invested: round2(invested), balanceNow: round2(received - outSoFar - invested),
    free, savingsTarget, toSave: round2(Math.max(0, savingsTarget - invested)), status
  };
}
