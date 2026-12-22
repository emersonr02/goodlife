// The numbers the nutri and the personal look at: the last full week (Monday to Sunday), next to
// the week before. The app does the sums; the AI only reads them.
import { trendWeight } from "./weightTrend.js";
import { mondayOf, parseDay, shiftDay, todayKey } from "./dates.js";
import { dailyTargets, dayActivity, totals } from "./nutrition.js";
import { workoutKcal } from "./training.js";
import { foodStatus } from "./dayComplete.js";

const r1 = x => Math.round(x * 10) / 10;
const avg = list => (list.length ? list.reduce((a, x) => a + x, 0) / list.length : null);

/** The last full calendar month and the one before it. */
export function monthRange(today = todayKey()) {
  const t = new Date(today + "T12:00:00");
  const first = new Date(t.getFullYear(), t.getMonth() - 1, 1), last = new Date(t.getFullYear(), t.getMonth(), 0);
  const pFirst = new Date(t.getFullYear(), t.getMonth() - 2, 1), pLast = new Date(t.getFullYear(), t.getMonth() - 1, 0);
  const k = x => x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
  return { from: k(first), to: k(last), prevFrom: k(pFirst), prevTo: k(pLast) };
}

/** The last full week, Monday to Sunday, and the one before: the same range until next Monday. */
export function weekRange(today = todayKey()) {
  const to = shiftDay(mondayOf(parseDay(today)), -1);
  return { from: shiftDay(to, -6), to, prevFrom: shiftDay(to, -13), prevTo: shiftDay(to, -7) };
}
const days = (from, to) => { const out = []; for (let x = from; x <= to; x = shiftDay(x, 1)) out.push(x); return out };
// the trend weight on a day (see weightTrend.js), as { date, kg }
const weightOn = (weights, day) => { const t = trendWeight(weights, day); return t ? { date: t.lastDate, kg: t.kg } : null };

function foodWeek(d, from, to) {
  const profile = d.config && d.config.profile;
  const rows = days(from, to).map(day => {
    const entries = (d.foodLog || []).filter(e => e.date === day);
    const w = weightOn(d.weights, day);
    const act = dayActivity(d, day, w && w.kg, workoutKcal);
    const t = profile && w ? dailyTargets(profile, w.kg, act.trainKcal, { stepsKcal: act.stepsKcal }) : null;
    const e = totals(entries);
    const water = (d.water || []).find(x => x.date === day);
    return { day, logged: entries.length > 0 && foodStatus(d, day).complete, partial: entries.length > 0 && !foodStatus(d, day).complete, kcal: Math.round(e.kcal), protein: Math.round(e.protein), carbs: Math.round(e.carbs), fat: Math.round(e.fat), targetKcal: t ? t.kcal : null, targetProtein: t ? t.protein : null, waterMl: water ? water.ml : 0 };
  });
  const logged = rows.filter(x => x.logged);
  return {
    daysLogged: logged.length,
    daysIncomplete: rows.filter(x => x.partial).length, // left out of the averages
    avgKcal: logged.length ? Math.round(avg(logged.map(x => x.kcal))) : null,
    avgTargetKcal: logged.length && logged[0].targetKcal ? Math.round(avg(logged.map(x => x.targetKcal || 0))) : null,
    avgProtein: logged.length ? Math.round(avg(logged.map(x => x.protein))) : null,
    proteinTarget: logged.length ? logged[0].targetProtein : null,
    daysProteinMet: logged.filter(x => x.targetProtein && x.protein >= x.targetProtein * 0.9).length,
    daysOverKcal: logged.filter(x => x.targetKcal && x.kcal > x.targetKcal + 100).length,
    avgCarbs: logged.length ? Math.round(avg(logged.map(x => x.carbs))) : null,
    avgFat: logged.length ? Math.round(avg(logged.map(x => x.fat))) : null,
    avgWaterMl: Math.round(avg(rows.map(x => x.waterMl)) || 0),
    perDay: rows
  };
}

function trainWeek(d, from, to) {
  const ws = (d.workouts || []).filter(w => w.date >= from && w.date <= to);
  const steps = (d.steps || []).filter(x => x.date >= from && x.date <= to).map(x => Number(x.steps) || 0);
  const sleep = (d.sleep || []).filter(x => x.date >= from && x.date <= to).map(x => Number(x.hours) || 0);
  return {
    workouts: ws.length,
    minutes: ws.reduce((a, w) => a + (Number(w.durationMin) || 0), 0),
    volumeKg: Math.round(ws.reduce((a, w) => a + (Number(w.volume) || 0), 0)),
    kcal: ws.reduce((a, w) => a + workoutKcal(w), 0),
    sessions: ws.map(w => ({ day: w.date, name: w.name, min: w.durationMin, volumeKg: w.volume, top: (w.exercises || []).map(e => e.name + " " + (e.kg || 0) + " kg x " + (e.reps || 0)) })),
    avgSteps: steps.length ? Math.round(avg(steps)) : null,
    avgSleepH: sleep.length ? r1(avg(sleep)) : null
  };
}

/** Top load per exercise this week against its last time before the week. */
function progress(d, from, to) {
  const out = [];
  const week = (d.workouts || []).filter(w => w.date >= from && w.date <= to);
  const before = (d.workouts || []).filter(w => w.date < from).sort((a, b) => b.date.localeCompare(a.date));
  const seen = new Set();
  for (const w of week) for (const e of w.exercises || []) {
    if (seen.has(e.name)) continue;
    seen.add(e.name);
    const prev = before.map(b => (b.exercises || []).find(x => x.name === e.name)).find(Boolean);
    if (prev) out.push({ exercise: e.name, now: Number(e.kg) || 0, before: Number(prev.kg) || 0 });
  }
  return out;
}

export function coachContext(d, role, today = todayKey(), period = "week") {
  const r = period === "month" ? monthRange(today) : weekRange(today);
  const profile = (d.config && d.config.profile) || {};
  const wNow = weightOn(d.weights, r.to), wBefore = weightOn(d.weights, r.prevTo), wMonth = weightOn(d.weights, shiftDay(r.to, -28));
  const base = { period: r.from + " a " + r.to, goal: profile.goal || null, weightKg: wNow ? wNow.kg : null, weightChange7d: wNow && wBefore ? r1(wNow.kg - wBefore.kg) : null, weightChange28d: wNow && wMonth ? r1(wNow.kg - wMonth.kg) : null };
  if (role === "nutri") { const now = foodWeek(d, r.from, r.to); return { ...base, thisPeriod: period === "month" ? (({ perDay, ...x }) => x)(now) : now, previousPeriod: (({ perDay, ...x }) => x)(foodWeek(d, r.prevFrom, r.prevTo)) } }
  const plan = (d.config && d.config.workoutPlan) || [];
  return { ...base, plannedPerWeek: ((d.config && d.config.gymDays) || []).length || null, planDays: plan.map(p => p.name), thisPeriod: trainWeek(d, r.from, r.to), previousPeriod: (({ sessions, ...x }) => x)(trainWeek(d, r.prevFrom, r.prevTo)), loads: progress(d, r.from, r.to) };
}
