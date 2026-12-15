// Money beyond one month: yearly costs set aside a little each month, where to cut, other
// accounts kept by hand, and net worth.
import { daysBetween, todayKey } from "./dates.js";
import { cycleBack } from "./report.js";
import { detectSubscriptions, merchantKey } from "./subscriptions.js";
import { addMonths } from "./deadlines.js";
import { balances } from "./accounts.js";
import { debtStatus } from "./finance.js";

const r2 = x => Math.round((Number(x) || 0) * 100) / 100;

/** Usual yearly costs, to add in one tap. */
export const FUND_PRESETS = ["Seguro do carro", "IUC", "Inspeção do carro", "Seguro de casa", "Assinaturas anuais", "Presentes de Natal", "Férias"];

/**
 * A yearly cost: how much is already put aside and how much to put aside each month so the
 * money is there on the day. { left, months, perMonth, ready, daysLeft }
 */
export function fundStatus(f, today = todayKey()) {
  const amount = r2(f.amount), saved = r2(f.saved);
  const left = Math.max(0, r2(amount - saved));
  const daysLeft = f.due ? daysBetween(today, f.due) : 365;
  const months = Math.max(1, Math.ceil(daysLeft / 30.4));
  return { amount, saved, left, months, perMonth: r2(left / months), ready: left <= 0, daysLeft };
}

/** What all the yearly costs ask for this month. */
export const fundsMonthly = (funds, today = todayKey()) => r2((funds || []).reduce((a, f) => a + fundStatus(f, today).perMonth, 0));

/** After paying a yearly cost: start again from zero for the next date. */
export const fundPaid = f => ({ saved: 0, due: addMonths(f.due || todayKey(), Number(f.months) || 12) });

const inCycle = (t, c) => t.date >= c.start && t.date <= c.end;

/**
 * Where to cut: categories that went up against the average of the 3 cycles before, small
 * expenses that add up (5 or more under 10 €), and the subscriptions with their yearly cost.
 * Looks at the last finished cycle.
 */
export function whereToCut(tx, config, today = todayKey()) {
  const last = cycleBack(config, today, 1);
  const before = [2, 3, 4].map(b => cycleBack(config, today, b));
  const fixed = new Set(((config && config.budget) || []).filter(b => b.fixed).map(b => b.cat));
  const out = (tx || []).filter(t => t.type === "out" && !fixed.has(t.category));
  const byCat = (list, c) => list.filter(t => inCycle(t, c)).reduce((m, t) => m.set(t.category, (m.get(t.category) || 0) + (Number(t.amount) || 0)), new Map());
  const now = byCat(out, last);
  const prev = before.map(c => byCat(out, c));
  const seen = before.filter((_, i) => [...prev[i].values()].some(v => v > 0)).length;
  const rises = seen ? [...now.entries()].map(([cat, v]) => {
    const avg = prev.reduce((a, m) => a + (m.get(cat) || 0), 0) / seen;
    return { cat, now: r2(v), avg: r2(avg), diff: r2(v - avg) };
  }).filter(x => x.diff >= 15 && x.diff >= x.avg * 0.2).sort((a, b) => b.diff - a.diff).slice(0, 4) : [];
  const small = new Map();
  for (const t of out.filter(t => inCycle(t, last) && Number(t.amount) < 10)) {
    const k = merchantKey(t) || t.category;
    const x = small.get(k) || { name: (t.note || t.category).trim(), count: 0, total: 0 };
    x.count++; x.total += Number(t.amount) || 0;
    small.set(k, x);
  }
  const habits = [...small.values()].filter(x => x.count >= 5).map(x => ({ ...x, total: r2(x.total) })).sort((a, b) => b.total - a.total).slice(0, 3);
  const subs = detectSubscriptions(tx, config, today);
  return { cycle: last, rises, habits, subs, subsPerYear: r2(subs.reduce((a, s) => a + s.perYear, 0)), empty: !rises.length && !habits.length && !subs.length };
}

/**
 * Net worth: the accounts the app follows (checking and reserve), the other accounts kept by
 * hand (meal card, cash, shared account), minus what is still owed on debts.
 */
export function netWorth(config, tx, debts = [], today = todayKey()) {
  const b = balances(config, tx, today);
  const others = ((config && config.otherAccounts) || []).reduce((a, x) => a + (Number(x.balance) || 0), 0);
  // debts in euros only (an installment in another currency would need today's rate)
  const owed = (debts || []).filter(x => !x.closed && (!x.currency || x.currency === "EUR")).reduce((a, x) => a + (Number(x.amount) || 0) * debtStatus(x, tx).left, 0);
  return { configured: b.configured, checking: b.checking, reserve: b.reserve, others: r2(others), owed: r2(owed), total: r2(b.checking + b.reserve + others - owed) };
}
