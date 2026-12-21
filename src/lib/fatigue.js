// Muscle fatigue map: how tired each muscle is now, from the sets of the last days.
// - Each set loads the muscles of its movement: 1 for the main muscle, less for the helpers
//   (e.g. bench press: chest 1, front shoulders 0.5, triceps 0.5).
// - A set counts in full when close to failure (3 or fewer reps in reserve, estimated from your
//   best recent max of that exercise) and less when easy, down to 0.25 at 6+ in reserve.
// - Recovery is linear: big muscles take ~72 h, small ones ~48 h (the usual 48-72 h guidance).
// - 100% = about the weekly-session dose that leaves a muscle fully worked (8 hard sets for big
//   muscles, 6 for small ones).
import { findExerciseByName } from "../catalog/exercises.js";
import { setWeight, workoutEffort } from "./effort.js";

export const MUSCLES = {
  chest: { label: "Peito", big: true }, frontDelt: { label: "Ombro anterior" }, sideDelt: { label: "Ombro lateral" },
  rearDelt: { label: "Ombro posterior" }, biceps: { label: "Bíceps" }, triceps: { label: "Tríceps" }, forearms: { label: "Antebraços" },
  abs: { label: "Abdômen" }, lats: { label: "Dorsais", big: true }, traps: { label: "Trapézio" }, lowerBack: { label: "Lombar" },
  glutes: { label: "Glúteos", big: true }, quads: { label: "Quadríceps", big: true }, hamstrings: { label: "Posteriores", big: true },
  calves: { label: "Panturrilhas" }
};

const SLOT_MUSCLES = {
  "press-h": { chest: 1, frontDelt: 0.5, triceps: 0.5 }, "press-incline": { chest: 1, frontDelt: 0.6, triceps: 0.4 },
  "press-chest2": { chest: 1, triceps: 0.6, frontDelt: 0.4 }, "fly": { chest: 1, frontDelt: 0.3 },
  "pull-v": { lats: 1, biceps: 0.5, rearDelt: 0.3, forearms: 0.3 }, "pull-h": { lats: 0.8, traps: 0.6, rearDelt: 0.5, biceps: 0.5, lowerBack: 0.2 },
  "pullover": { lats: 1, chest: 0.4, triceps: 0.3 }, "rear-delt": { rearDelt: 1, traps: 0.4 }, "traps": { traps: 1, forearms: 0.3 },
  "press-v": { frontDelt: 1, sideDelt: 0.5, triceps: 0.5 }, "lateral": { sideDelt: 1, traps: 0.3 }, "front-raise": { frontDelt: 1 },
  "biceps": { biceps: 1, forearms: 0.4 }, "biceps-hammer": { biceps: 0.8, forearms: 0.8 }, "biceps-incline": { biceps: 1, forearms: 0.3 },
  "triceps": { triceps: 1 }, "triceps-compound": { triceps: 1, chest: 0.5, frontDelt: 0.4 },
  "squat": { quads: 1, glutes: 0.8, hamstrings: 0.3, lowerBack: 0.4, abs: 0.3 }, "leg-press": { quads: 1, glutes: 0.6, hamstrings: 0.2 },
  "hinge": { hamstrings: 1, glutes: 0.9, lowerBack: 0.8, traps: 0.3, forearms: 0.4 }, "lunge": { quads: 1, glutes: 0.9, hamstrings: 0.3 },
  "quad-iso": { quads: 1 }, "ham-iso": { hamstrings: 1 }, "glute": { glutes: 1, hamstrings: 0.4 }, "calves": { calves: 1 },
  "core": { abs: 1, lowerBack: 0.2 }
};

const RECOVERY_H = m => (MUSCLES[m].big ? 72 : 48);
const CAPACITY = m => (MUSCLES[m].big ? 8 : 6);

/** Muscles worked by one exercise name, with weights (unknown exercises count for nothing). */
export function musclesOf(name) {
  const cat = findExerciseByName(name);
  if (!cat) return {};
  const out = {};
  cat.slots.forEach((sl, i) => {
    const m = SLOT_MUSCLES[sl];
    if (!m) return;
    const share = i === 0 ? 1 : 0.6; // secondary slots of the same exercise count less
    for (const [k, v] of Object.entries(m)) out[k] = Math.max(out[k] || 0, v * share);
  });
  return out;
}

/**
 * Fatigue per muscle now: { muscle: { pct, readyInH } }. A workout counts from its date at the
 * time it was saved (or noon of that day).
 */
export function fatigueMap(workouts, now = new Date()) {
  const load = Object.fromEntries(Object.keys(MUSCLES).map(m => [m, 0]));
  const last = {};
  for (const w of workouts || []) {
    const t = w.createdAt ? new Date(w.createdAt) : new Date(w.date + "T12:00:00");
    const h = (now - t) / 3600000;
    if (h < 0 || h > 96) continue;
    for (const e of workoutEffort(w, workouts)) {
      const sets = e.sets.reduce((a, x) => a + setWeight(x.rir), 0);
      if (!sets) continue;
      for (const [m, wgt] of Object.entries(musclesOf(e.name))) {
        const left = Math.max(0, 1 - h / RECOVERY_H(m));
        if (!left) continue;
        load[m] += sets * wgt * left;
        last[m] = Math.max(last[m] || 0, left > 0 ? RECOVERY_H(m) - h : 0);
      }
    }
  }
  const out = {};
  for (const m of Object.keys(MUSCLES)) {
    const pct = Math.min(100, Math.round((load[m] / CAPACITY(m)) * 100));
    out[m] = { pct, readyInH: pct ? Math.max(0, Math.round(last[m] || 0)) : 0 };
  }
  return out;
}

/** Colour band of a fatigue %. */
export const fatigueTone = pct => (pct >= 75 ? "high" : pct >= 45 ? "mid" : pct >= 15 ? "low" : "fresh");

/** How tired the main muscles of a list of exercises are: the most tired one, { muscle, pct, readyInH } or null. */
export function dayFatigue(exercises, map) {
  let worst = null;
  for (const e of exercises || []) {
    for (const [m, w] of Object.entries(musclesOf(e.name))) {
      if (w < 1 || !map[m]) continue;
      if (!worst || map[m].pct > worst.pct) worst = { muscle: m, label: MUSCLES[m].label, pct: map[m].pct, readyInH: map[m].readyInH };
    }
  }
  return worst;
}

/**
 * Before a workout: with a main muscle still ≥ 60% tired, the light version is suggested, and
 * another plan day whose main muscles are below 35% is offered.
 */
export function fatigueAdvice(plan, dayIdx, workouts, now = new Date()) {
  const map = fatigueMap(workouts, now);
  const day = plan[dayIdx];
  const w = day ? dayFatigue(day.exercises, map) : null;
  if (!w || w.pct < 60) return null;
  let alt = null;
  plan.forEach((p, i) => {
    if (i === dayIdx || !(p.exercises || []).length) return;
    const f = dayFatigue(p.exercises, map);
    if (!f || f.pct < 35) if (!alt || (f ? f.pct : 0) < alt.pct) alt = { idx: i, name: p.name, pct: f ? f.pct : 0 };
  });
  return { ...w, alt, text: w.label + " ainda " + w.pct + "% cansado (pronto em ~" + w.readyInH + " h). Faça a versão leve" + (alt ? " ou troque para " + alt.name.replace(/ \(.*\)/, "") + ", com os músculos descansados." : ".") };
}
