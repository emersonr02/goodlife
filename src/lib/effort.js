// How hard each set was, from your own history: the best estimated 1-rep max (Epley) of the same
// exercise in the last 8 weeks (or one of the same movement with the same equipment), and from
// it how many reps were left in reserve (RIR).
import { EXERCISES, findExerciseByName } from "../catalog/exercises.js";

export const e1rm = (kg, reps) => (Number(kg) > 0 && Number(reps) > 0 ? Number(kg) * (1 + Math.min(Number(reps), 15) / 30) : 0);

/** Exercises that count as the same for the max: itself, then same first slot and same equipment. */
function kin(name) {
  const cat = findExerciseByName(name);
  if (!cat) return [name];
  const same = EXERCISES.filter(e => e.id !== cat.id && e.slots[0] === cat.slots[0] && e.needs.slice().sort().join() === cat.needs.slice().sort().join());
  return [cat.name, ...same.map(e => e.name)];
}

/** Best estimated max of an exercise from workouts before `date` (8 weeks), or null. */
export function bestE1rm(workouts, name, date, extraSets = []) {
  const from = new Date(new Date(date + "T12:00:00").getTime() - 56 * 864e5).toISOString().slice(0, 10);
  const names = kin(name);
  let own = 0, similar = 0;
  for (const w of workouts || []) {
    if (w.date >= date || w.date < from) continue;
    for (const e of w.exercises || []) {
      const i = names.indexOf(e.name);
      if (i < 0) continue;
      const sets = e.log && e.log.length ? e.log : [{ kg: e.kg, reps: e.reps }];
      const best = Math.max(0, ...sets.map(s => e1rm(s.kg, s.reps)));
      if (i === 0) own = Math.max(own, best); else similar = Math.max(similar, best);
    }
  }
  const today = Math.max(0, ...extraSets.map(s => e1rm(s.kg, s.reps)));
  const base = own || similar;
  return base || today ? Math.max(base, today) : null;
}

/** Reps left in reserve for a set, given the max; null when unknown (no history or no load). */
export function repsInReserve(kg, reps, max) {
  if (!max || !(Number(kg) > 0)) return null;
  const possible = 30 * (max / Number(kg) - 1);
  return Math.max(0, Math.round(possible - Number(reps)));
}

/** How much a set counts toward fatigue: 1 up to 3 in reserve, then less (0.25 at 6 or more). */
export const setWeight = rir => (rir == null || rir <= 3 ? 1 : Math.max(0.25, 1 - (rir - 3) * 0.25));

/** Energy per unit of work rises with load (Scott: heavier lifting is less efficient): 0.94 at 30% of max, 1.09 at 80%. */
export const intensityFactor = (kg, max) => (max && Number(kg) > 0 ? 0.85 + 0.3 * Math.min(1, Number(kg) / max) : 1);

/** For a saved workout: per exercise, the max used and each set's reserve. */
export function workoutEffort(w, workouts) {
  return (w.exercises || []).map(e => {
    const sets = e.log && e.log.length ? e.log : Array.from({ length: Number(e.sets) || 0 }, () => ({ kg: e.kg, reps: e.reps }));
    const max = bestE1rm(workouts, e.name, w.date, sets);
    return { name: e.name, max, sets: sets.map(s => ({ ...s, rir: repsInReserve(s.kg, s.reps, max) })) };
  });
}
