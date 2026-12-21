// Runs and keeps the Nutri and Personal reviews in config/coach:
// { [role + "-" + period]: latest, history: { [role]: [..., up to 24] }, seen: { [key]: at } }.
// Weekly reviews run by themselves from Monday, monthly ones from the 1st, once each.
import { aiCoach, aiConfigured } from "../data/ai.js";
import { coachContext, monthRange, weekRange } from "./coachWeek.js";
import { todayKey } from "./dates.js";

export const ROLES = ["nutri", "personal"];
export const rangeOf = (period, today = todayKey()) => (period === "month" ? monthRange(today) : weekRange(today));

export async function loadCoach(d) {
  try { return (await d.db.doc("config/coach").get()).data() || {} } catch (_) { return {} }
}

export async function runCoach(d, role, period = "week") {
  const r = rangeOf(period);
  const res = await aiCoach(role, coachContext(d, role, todayKey(), period), period);
  const entry = { ...res, role, period, from: r.from, to: r.to, at: new Date().toISOString() };
  const cur = await loadCoach(d);
  const key = role + "-" + period;
  const history = { ...(cur.history || {}) };
  history[role] = [entry, ...(history[role] || []).filter(x => !(x.period === period && x.to === r.to))].slice(0, 24);
  await d.db.doc("config/coach").set({ ...cur, [key]: entry, history });
  return entry;
}

let running = false;
/** On opening the app: the weekly reviews that are due, then the monthly ones (in the first week). */
export async function autoCoach(d) {
  if (running || !d.loaded || !aiConfigured() || !d.config) return;
  running = true;
  try {
    const cur = await loadCoach(d);
    const due = [];
    for (const role of ROLES) {
      if (!cur[role + "-week"] || cur[role + "-week"].to !== rangeOf("week").to) due.push([role, "week"]);
      if (new Date().getDate() <= 7 && (!cur[role + "-month"] || cur[role + "-month"].to !== rangeOf("month").to)) due.push([role, "month"]);
    }
    for (const [role, period] of due) await runCoach(d, role, period).catch(() => null);
  } finally { running = false }
}

export async function markCoachSeen(d, key) {
  const cur = await loadCoach(d);
  await d.db.doc("config/coach").set({ ...cur, seen: { ...(cur.seen || {}), [key]: new Date().toISOString() } });
}
