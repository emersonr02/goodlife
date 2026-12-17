// Workout mode: a live session built from the plan, saved in the same shape as manual logs
// (so the progression rules keep working), plus records and stats for the summary screen.
import { dayKey } from "./dates.js";
import { lastEntry, parseTarget, suggestFor, adjustForWeek } from "./training.js";
import { findExerciseByName, SLOTS } from "../catalog/exercises.js";

const norm = s => String(s || "").trim().toLowerCase();

/** Estimated one-rep max (Epley). Above 12 reps the estimate drifts, so reps are capped. */
export function e1rm(kg, reps) {
  const w = Number(kg) || 0, r = Math.min(12, Number(reps) || 0);
  if (!w || !r) return 0;
  return r === 1 ? w : Math.round(w * (1 + r / 30) * 10) / 10;
}

/** Rest between sets: the plan's value, otherwise by rep range and type of exercise. */
export function defaultRest(pe) {
  if (Number(pe.rest)) return Number(pe.rest);
  const t = parseTarget(pe.reps);
  if (t && t.hi <= 6) return 180;
  const ex = findExerciseByName(pe.name);
  const compound = !!(ex && SLOTS[ex.slots[0]] && SLOTS[ex.slots[0]].compound);
  return compound ? 120 : 75;
}

/**
 * A new session from a plan day. Every set comes pre-filled: the suggested load
 * (up 2.5 kg when the last session earned it) and the reps to aim for.
 */
export function startSession(planDay, dayIndex, workouts, now = new Date(), { light = false, week = "volume" } = {}) {
  return {
    light, weekType: week,
    planDay: dayIndex + 1,
    name: planDay.name || "Treino",
    date: dayKey(now),
    startedAt: now.toISOString(),
    exercises: (planDay.exercises || []).map(pe => {
      const base = suggestFor(workouts, pe, { light });
      // strength and deload weeks change reps, load and sets from the normal suggestion
      const wk = week !== "volume" ? adjustForWeek(week, pe, base) : null;
      const s = wk ? { ...base, kg: wk.kg, hint: wk.hint, up: false, down: false } : base;
      const last = lastEntry(workouts, pe.name);
      const t = parseTarget(wk ? wk.target : pe.reps);
      const kg = s.kg === "" ? "" : Number(s.kg);
      const lastReps = last ? Number(last.reps) || 0 : 0;
      // After a load increase aim for the bottom of the range; otherwise one more rep than last time.
      const reps = !t ? "" : wk || s.up || !lastReps ? t.lo : Math.min(t.hi, Math.max(t.lo, lastReps + 1));
      // the light version drops one set (never below two)
      const n0 = wk ? wk.sets : Math.max(1, Number(pe.sets) || 3);
      const n = light ? Math.max(Math.min(2, n0), n0 - 1) : n0;
      return {
        name: pe.name, target: wk ? wk.target : pe.reps || "", rest: defaultRest(pe) + (wk ? wk.restPlus : 0), hint: s.hint, up: !!s.up, down: !!s.down,
        last: last ? { date: last.date, kg: Number(last.kg) || 0, reps: lastReps, sets: Number(last.sets) || 0, log: last.log || null } : null,
        sets: Array.from({ length: n }, () => ({ kg, reps, done: false }))
      };
    })
  };
}

/**
 * Marks a set as done (with the time, `at`) and copies its numbers forward to the sets that
 * are still open.
 */
export function completeSet(session, exIndex, setIndex, values = {}, now = new Date()) {
  const exercises = session.exercises.map((ex, i) => {
    if (i !== exIndex) return ex;
    const sets = ex.sets.map((s, j) => (j === setIndex ? { ...s, ...values, done: true, at: values.at || now.toISOString() } : s));
    const doneSet = sets[setIndex];
    for (let j = setIndex + 1; j < sets.length; j++) if (!sets[j].done) sets[j] = { ...sets[j], kg: doneSet.kg };
    return { ...ex, sets };
  });
  return { ...session, exercises };
}

/** Where the session is: the next open set, or null when everything is done. */
export function nextOpenSet(session) {
  for (let i = 0; i < session.exercises.length; i++) {
    const j = session.exercises[i].sets.findIndex(s => !s.done);
    if (j >= 0) return { exIndex: i, setIndex: j };
  }
  return null;
}

/**
 * One exercise as it is stored: sets, reps and kg describe the working sets at the top load
 * (reps = the lowest of them, so "top of the range on every set" stays meaningful), and
 * `log` keeps every set as done.
 */
export function summarizeExercise(ex) {
  const done = ex.sets.filter(s => s.done && Number(s.reps) > 0);
  if (!done.length) return null;
  const top = Math.max(...done.map(s => Number(s.kg) || 0));
  const atTop = done.filter(s => (Number(s.kg) || 0) === top);
  return {
    name: ex.name,
    sets: atTop.length,
    reps: Math.min(...atTop.map(s => Number(s.reps))),
    kg: top || "",
    log: done.map(s => ({ kg: Number(s.kg) || 0, reps: Number(s.reps) }))
  };
}

const setVolume = log => log.reduce((a, s) => a + (Number(s.kg) || 0) * (Number(s.reps) || 0), 0);

/** A session left open (minimised and finished hours later) ends ~10 min after its last set. */
const LAST_SET_GRACE = 10 * 60000;

/**
 * Calories of a strength session, from what was done (not just the clock):
 * - time under load: about 3 s per rep, at MET 6 for big compound lifts and 4 for isolation;
 * - the rest of the session (rests, moving around) at MET 2.5;
 * - kcal per MET-minute = 3.5 × body kg / 200 (the standard formula);
 * - plus the work of lifting: about 6 kcal per tonne of volume (load × reps).
 */
export function strengthKcal(exercises, durationMin, kg = 75) {
  let workMin = 0, metMin = 0, volume = 0;
  for (const e of exercises || []) {
    const cat = findExerciseByName(e.name);
    const compound = cat ? cat.slots.some(sl => SLOTS[sl] && SLOTS[sl].compound) : false;
    for (const st of e.log || []) {
      const m = ((Number(st.reps) || 0) * 3) / 60;
      workMin += m;
      metMin += m * (compound ? 6 : 4);
      volume += (Number(st.kg) || 0) * (Number(st.reps) || 0);
    }
  }
  const restMin = Math.max(0, (Number(durationMin) || 0) - workMin);
  metMin += restMin * 2.5;
  return Math.round(metMin * 3.5 * (Number(kg) || 75) / 200 + (volume / 1000) * 6);
}

/** The workout document saved at the end. `kg` is the person's body weight, for the calories. */
export function sessionToWorkout(session, now = new Date(), kg = 75) {
  const exercises = session.exercises.map(summarizeExercise).filter(Boolean);
  const started = new Date(session.startedAt);
  const sets = session.exercises.flatMap(e => e.sets || []).filter(s => s.done && s.at)
    .map(s => new Date(s.at).getTime()).filter(t => t >= started.getTime() && t <= now.getTime());
  const end = sets.length ? Math.min(now.getTime(), Math.max(...sets) + LAST_SET_GRACE) : now.getTime();
  const durationMin = Math.max(1, Math.round((end - started) / 60000) || 1);
  return {
    date: session.date, planDay: session.planDay, name: session.name, durationMin,
    ...(session.weekType && session.weekType !== "volume" ? { weekType: session.weekType } : {}),
    kcal: strengthKcal(exercises, durationMin, kg), exercises, createdAt: now.toISOString(),
    volume: Math.round(exercises.reduce((a, e) => a + setVolume(e.log), 0))
  };
}

/** Best load and best estimated max for an exercise in past workouts. */
export function bestsFor(workouts, name) {
  const key = norm(name);
  let kg = 0, est = 0, reps = 0;
  for (const w of workouts) for (const e of w.exercises || []) {
    if (norm(e.name) !== key) continue;
    const sets = e.log && e.log.length ? e.log : [{ kg: e.kg, reps: e.reps }];
    for (const s of sets) {
      const k = Number(s.kg) || 0, r = Number(s.reps) || 0;
      if (k > kg || (k === kg && r > reps)) { kg = k; reps = r }
      est = Math.max(est, e1rm(k, r));
    }
  }
  return { kg, reps, e1rm: est };
}

/**
 * Records set by a finished workout against everything before it. A first time is not a
 * record; it is listed apart so the summary can say "primeira vez".
 */
export function newRecords(workout, history) {
  const before = history.filter(w => w !== workout && !(w.date === workout.date && w.createdAt === workout.createdAt));
  const records = [], firsts = [];
  for (const e of workout.exercises || []) {
    const prev = bestsFor(before, e.name);
    const now = bestsFor([workout], e.name);
    if (!prev.kg && !prev.e1rm) { firsts.push(e.name); continue }
    if (now.kg > prev.kg) records.push({ name: e.name, kind: "kg", value: now.kg, previous: prev.kg });
    else if (now.e1rm > prev.e1rm + 0.4) records.push({ name: e.name, kind: "e1rm", value: now.e1rm, previous: prev.e1rm });
  }
  return { records, firsts };
}
