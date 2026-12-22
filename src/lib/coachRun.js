// Runs and keeps the Nutri and Personal reviews in config/coach:
// { [role + "-" + period]: latest, history: { [role]: [..., up to 24] }, seen: { [key]: at } }.
// Weekly reviews run by themselves from Monday, monthly ones from the 1st, once each.
import { aiCoach, aiConfigured } from "../data/ai.js";
import { coachContext, monthRange, weekRange } from "./coachWeek.js";
import { todayKey } from "./dates.js";

export const ROLES = ["nutri", "personal"];
export const COACH_EVENT = "avida-coach";
export const rangeOf = (period, today = todayKey()) => (period === "month" ? monthRange(today) : weekRange(today));

/** For showing: an unreadable document just looks empty. Never write from this. */
export async function loadCoach(d) {
  try { return (await d.db.doc("config/coach").get()).data() || {} } catch (_) { return {} }
}

// Changes go one at a time, each from a fresh read, and a failed read stops the write: writing
// over a read that failed erased the history, and two at once lost one of them.
let queue = Promise.resolve();
export function changeCoach(d, change) {
  const job = queue.then(async () => {
    const cur = (await d.db.doc("config/coach").get()).data() || {};
    await d.db.doc("config/coach").set(change(cur));
    if (typeof window !== "undefined") window.dispatchEvent(new Event(COACH_EVENT));
  });
  queue = job.catch(() => {});
  return job;
}

export async function runCoach(d, role, period = "week") {
  const r = rangeOf(period);
  const res = await aiCoach(role, coachContext(d, role, todayKey(), period), period);
  const entry = { ...res, role, period, from: r.from, to: r.to, at: new Date().toISOString() };
  await changeCoach(d, cur => {
    const history = { ...(cur.history || {}) };
    history[role] = [entry, ...(history[role] || []).filter(x => !(x.period === period && x.to === r.to))].slice(0, 24);
    return { ...cur, [role + "-" + period]: entry, history };
  });
  return entry;
}

/** Something to look at in the range: food for the nutri; a workout or steps for the personal. */
export function hasCoachData(d, role, { from, to }) {
  const any = list => (list || []).some(x => x.date >= from && x.date <= to);
  return role === "nutri" ? any(d.foodLog) : any(d.workouts) || any(d.steps);
}

/** The reviews that are due today: [[role, period]]. */
export function dueReviews(d, cur, today = todayKey()) {
  const due = [];
  for (const role of ROLES) for (const period of ["week", "month"]) {
    if (period === "month" && Number(today.slice(8, 10)) > 7) continue;
    const r = rangeOf(period, today), last = cur[role + "-" + period];
    if (last && last.to >= r.to) continue;
    if (hasCoachData(d, role, r)) due.push([role, period]);
  }
  return due;
}

const TRY_KEY = "avida-coach-try";
let running = false;
/** On opening the app: the reviews that are due. After a failure it waits 3 hours. */
export async function autoCoach(d) {
  if (running || !d.synced || !aiConfigured() || !d.config) return;
  try { if (Date.now() - Number(localStorage.getItem(TRY_KEY) || 0) < 3 * 3600000) return } catch (_) { /* no storage */ }
  running = true;
  try {
    const cur = (await d.db.doc("config/coach").get()).data() || {};
    for (const [role, period] of dueReviews(d, cur)) await runCoach(d, role, period);
  } catch (_) {
    try { localStorage.setItem(TRY_KEY, String(Date.now())) } catch (_) { /* no storage */ }
  } finally { running = false }
}

export const markCoachSeen = (d, keys) => changeCoach(d, cur => {
  const at = new Date().toISOString();
  return { ...cur, seen: { ...(cur.seen || {}), ...Object.fromEntries([].concat(keys).map(k => [k, at])) } };
});
