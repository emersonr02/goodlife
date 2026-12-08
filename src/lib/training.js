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

// Workouts confirmed in "Fechar o dia" are assumed, not measured: they never drive the loads.
const measured = w => w && w.source !== "fechar-o-dia";

export function lastEntry(workouts, name) {
  return history(workouts, name, 1)[0] || null;
}

/** The last `n` times an exercise was done (most recent first), measured workouts only. */
export function history(workouts, name, n = 3) {
  const key = norm(name);
  if (!key) return [];
  const out = [];
  for (const w of (workouts || []).filter(measured).sort(byRecent)) {
    const e = (w.exercises || []).find(x => norm(x.name) === key);
    if (e) out.push({ date: w.date, ...e });
    if (out.length >= n) break;
  }
  return out;
}

const LEGS = /agachamento|leg press|prensa|peso morto|hip thrust|levantamento terra|stiff|afundo|búlgaro|bulgaro/i;
const SMALL = /elevaç|elevac|curl|rosca|tríceps|triceps|extensão|extensao|crucifixo|face pull|abdominal|gémeos|gemeos|panturrilha|encolhimento|flexão de punho|kickback|pullover/i;

/** How much a load goes up: legs take bigger jumps, small muscles and light dumbbells smaller ones. */
export function loadStep(name, kg) {
  if (kg > 0 && kg < 10) return 1;
  if (LEGS.test(name)) return 5;
  if (SMALL.test(name)) return /halter|haltere|dumbbell/i.test(name) ? 2 : 1;
  return 2.5;
}
const round = (x, step) => Math.max(0, Math.round(x / step) * step);

/**
 * Double progression: the top of the rep range on all planned sets -> a step up next time.
 * Two sessions in a row below the bottom of the range at the same load -> 10 % down, to build
 * back up (a stall usually means the jump was too big or recovery is short).
 * With `light` (a bad night) the load is held and nothing goes up.
 */
export function suggestFor(workouts, pe, { light = false } = {}) {
  const [last, prev] = history(workouts, pe.name, 2);
  if (!last) return { kg: "", hint: "", up: false, down: false };
  const t = parseTarget(pe.reps);
  const kg = Number(last.kg) || 0;
  const did = (last.sets || "?") + "×" + (last.reps || "?") + (kg ? " @ " + num1(kg) + " kg" : "");
  if (light) return { kg: kg || "", hint: "Hoje mantém a carga: " + did, up: false, down: false };
  if (t && kg > 0 && Number(last.reps) >= t.hi && Number(last.sets) >= Number(pe.sets || 0)) {
    const step = loadStep(pe.name, kg);
    return { kg: kg + step, hint: "Sobe " + num1(step) + " kg: da última vez fizeste " + did, up: true, down: false };
  }
  if (t && kg > 0 && prev && Number(prev.kg) === kg && Number(last.reps) < t.lo && Number(prev.reps) < t.lo) {
    const lower = round(kg * 0.9, kg < 10 ? 0.5 : kg < 20 ? 1 : 2.5);
    return { kg: lower, hint: "Duas sessões abaixo de " + t.lo + " repetições com " + num1(kg) + " kg: baixa para " + num1(lower) + " kg e volta a subir", up: false, down: true };
  }
  return { kg: kg || "", hint: "Última vez: " + did, up: false, down: false };
}

/**
 * Readiness from last night: under 6 h (or 1.5 h short of the target) suggests a lighter
 * workout. Returns { light, hours, text } or null without data.
 */
export function readiness(sleep, today, targetHours = 7.5) {
  const night = (sleep || []).find(s => s.date === today);
  if (!night || !(Number(night.hours) > 0)) return null;
  const h = Number(night.hours);
  const light = h < 6 || h < targetHours - 1.5;
  return { light, hours: h, text: light ? "Dormiste " + num1(h) + " h. Faz a versão leve: uma série a menos e a carga de sempre." : "" };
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
