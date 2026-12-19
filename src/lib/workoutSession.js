// Workout mode: a live session built from the plan, saved in the same shape as manual logs
// (so the progression rules keep working), plus records and stats for the summary screen.
import { dayKey } from "./dates.js";
import { lastEntry, parseTarget, suggestFor, adjustForWeek } from "./training.js";
import { findExerciseByName, SLOTS } from "../catalog/exercises.js";
import { bestE1rm, intensityFactor } from "./effort.js";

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

/*
 * Calories of a strength session from the work itself, without the clock:
 * each rep lifts (load + the part of the body that moves) through the exercise's range;
 * muscles turn about 20% of the energy into lifting, and lowering and holding the weight add
 * about 30%, so energy = mechanical work × 6.5. That gives ~1 kcal per heavy squat rep and
 * ~0.5 kcal per bench rep, in line with what is measured for single sets.
 * Each set also costs its recovery. Measured per set (Scott et al., 5 lifts, oxygen and lactate),
 * the total splits into ~18% oxygen during the set, ~31% anaerobic and ~51% oxygen in the
 * recovery after it (EPOC): the recovery is about as large as the set itself (51/49).
 * The same studies find the total cost follows the work done (r 0.92 to 0.997), which is why the
 * calculation starts from load x reps x range. Time on the clock is never used.
 */
const EFFORT = 6.5;
const RECOVERY = 51 / 49;
// [range of motion in metres, share of body weight lifted on each rep]
const SLOT_WORK = {
  "press-h": [0.45, 0], "press-incline": [0.45, 0], "press-chest2": [0.45, 0], "fly": [0.4, 0],
  "pull-v": [0.5, 0], "pull-h": [0.4, 0], "pullover": [0.5, 0], "rear-delt": [0.4, 0], "traps": [0.1, 0],
  "press-v": [0.5, 0], "lateral": [0.45, 0], "front-raise": [0.5, 0],
  "biceps": [0.4, 0], "biceps-hammer": [0.4, 0], "biceps-incline": [0.4, 0], "triceps": [0.3, 0], "triceps-compound": [0.4, 0],
  "squat": [0.5, 0.85], "leg-press": [0.5, 0], "hinge": [0.5, 0.5], "lunge": [0.45, 0.85],
  "quad-iso": [0.35, 0], "ham-iso": [0.3, 0], "glute": [0.25, 0.4], "calves": [0.08, 1], "core": [0.25, 0.35]
};
// body-weight versions lift the body itself (push-ups, pull-ups, dips, inverted rows)
const BODY_SHARE = { "press-h": 0.65, "press-chest2": 0.95, "triceps-compound": 0.95, "pull-v": 1, "pull-h": 0.6 };
const BODY_GEAR = ["pullupbar", "dipbars", "trx", "bands"];

/** kcal of one exercise from its sets (load × reps), its range of motion and, when it moves the body, the body weight. */
export function exerciseKcal(name, log, kg = 75, max = null) {
  const cat = findExerciseByName(name);
  const slot = cat ? cat.slots.find(sl => SLOT_WORK[sl]) : null;
  if (cat && !slot) return 0; // cardio is counted by time elsewhere
  const [rom, share0] = slot ? SLOT_WORK[slot] : [0.4, 0];
  const bodyOnly = cat && cat.needs.every(n => BODY_GEAR.includes(n));
  const share = bodyOnly && BODY_SHARE[slot] != null ? BODY_SHARE[slot] : share0;
  const pair = cat && cat.needs.includes("dumbbells") && !cat.uni ? 2 : 1; // one dumbbell is written down, two are lifted
  const sides = cat && cat.uni ? 2 : 1; // reps are per side
  let joules = 0;
  for (const st of log || []) {
    const reps = (Number(st.reps) || 0) * sides;
    const load = (Number(st.kg) || 0) * pair + share * (Number(kg) || 75);
    joules += load * 9.81 * rom * reps * EFFORT * intensityFactor(st.kg, max);
  }
  return joules / 4184;
}

/**
 * kcal of a strength session: the sets plus the recovery each set costs.
 * `durationMin` is kept for callers but not used.
 */
export function strengthKcal(exercises, durationMin, kg = 75, history = [], date = null) {
  const sets = (exercises || []).reduce((a, e) => a + exerciseKcal(e.name, e.log, kg, date ? bestE1rm(history, e.name, date, e.log || []) : null), 0);
  return Math.round(sets * (1 + RECOVERY));
}

/** The workout document saved at the end. `kg` is the person's body weight, for the calories. */
export function sessionToWorkout(session, now = new Date(), kg = 75, history = []) {
  const exercises = session.exercises.map(summarizeExercise).filter(Boolean);
  const started = new Date(session.startedAt);
  const sets = session.exercises.flatMap(e => e.sets || []).filter(s => s.done && s.at)
    .map(s => new Date(s.at).getTime()).filter(t => t >= started.getTime() && t <= now.getTime());
  const end = sets.length ? Math.min(now.getTime(), Math.max(...sets) + LAST_SET_GRACE) : now.getTime();
  const durationMin = Math.max(1, Math.round((end - started) / 60000) || 1);
  return {
    date: session.date, planDay: session.planDay, name: session.name, durationMin,
    ...(session.weekType && session.weekType !== "volume" ? { weekType: session.weekType } : {}),
    kcal: strengthKcal(exercises, durationMin, kg, history, session.date), exercises, createdAt: now.toISOString(),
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
