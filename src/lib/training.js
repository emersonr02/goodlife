import { num1 } from "./format.js";

/** "8–10" -> {lo:8, hi:10}; "12" -> {lo:12, hi:12}; text without digits -> null */
export function parseTarget(t) {
  const m = String(t || "").match(/(\d+)\s*[–-]\s*(\d+)/);
  if (m) return { lo: +m[1], hi: +m[2] };
  const s = String(t || "").match(/\d+/);
  return s ? { lo: +s[0], hi: +s[0] } : null;
}

const byRecent = (a, b) => b.date.localeCompare(a.date) || String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
const norm = s => String(s || "").trim().toLowerCase();

export function lastEntry(workouts, name) {
  const key = norm(name);
  if (!key) return null;
  for (const w of workouts.slice().sort(byRecent)) {
    const e = (w.exercises || []).find(x => norm(x.name) === key);
    if (e) return { date: w.date, ...e };
  }
  return null;
}

/** Double progression: top of the rep range on all planned sets -> +2.5 kg next time. */
export function suggestFor(workouts, pe) {
  const last = lastEntry(workouts, pe.name);
  if (!last) return { kg: "", hint: "", up: false };
  const t = parseTarget(pe.reps);
  const kg = Number(last.kg) || 0;
  const did = (last.sets || "?") + "×" + (last.reps || "?") + (kg ? " @ " + num1(kg) + " kg" : "");
  if (t && kg > 0 && Number(last.reps) >= t.hi && Number(last.sets) >= Number(pe.sets || 0))
    return { kg: kg + 2.5, hint: "Sobe a carga: da última vez fizeste " + did, up: true };
  return { kg: kg || "", hint: "Última vez: " + did, up: false };
}

/** Index of the plan day that comes next in the rotation, skipping days with no exercises. */
export function nextPlanDay(plan, workouts) {
  if (!plan || !plan.length) return -1;
  const last = (workouts || []).filter(w => Number(w.planDay) > 0).sort(byRecent)[0];
  const start = last ? Number(last.planDay) % plan.length : 0;
  for (let k = 0; k < plan.length; k++) {
    const i = (start + k) % plan.length;
    if (((plan[i] && plan[i].exercises) || []).length) return i;
  }
  return start;
}

export function upNext(plan, workouts) {
  const out = [];
  plan.forEach((d, i) => (d.exercises || []).forEach(pe => {
    const s = suggestFor(workouts, pe);
    if (s.up) out.push({ day: i + 1, dayName: d.name, name: pe.name, kg: s.kg });
  }));
  return out;
}

/** Rough training volume (kg moved) for a workout. */
export const volume = w => (w.exercises || []).reduce((a, e) => a + (e.log && e.log.length
  ? e.log.reduce((s, x) => s + (Number(x.kg) || 0) * (Number(x.reps) || 0), 0)
  : (Number(e.sets) || 0) * (Number(e.reps) || 0) * (Number(e.kg) || 0)), 0);

/** Estimated kcal for a strength session: ~5 kcal/min if no value is given. */
export const workoutKcal = w => Number(w.kcal) || (Number(w.durationMin) ? Math.round(Number(w.durationMin) * 5) : 0);
