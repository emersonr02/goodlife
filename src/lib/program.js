// Training program generator.
// Input: what the person told us (days, minutes, goal, level, equipment, limitations).
// Output: a plan in the shape the app already uses ({ name, exercises: [{ name, sets, reps }] } per day),
// enriched with exercise ids, slots and rest times so exercises can be swapped later.
import { EXERCISES, EXERCISE_BY_ID, SLOTS } from "../catalog/exercises.js";

export const GOALS = [
  ["muscle", "Ganhar músculo"],
  ["fatloss", "Perder gordura mantendo músculo"],
  ["strength", "Ficar mais forte"],
  ["health", "Saúde e condição física"]
];
export const LEVELS = [
  ["beginner", "Estou a começar", "Menos de 6 meses a treinar"],
  ["intermediate", "Já treino há algum tempo", "6 meses a 2 anos"],
  ["advanced", "Treino há anos", "Mais de 2 anos, com técnica sólida"]
];
export const SPLITS = {
  fullbody: "Corpo inteiro",
  upperlower: "Superior e inferior",
  ppl: "Empurrar, puxar, pernas",
  "ppl-ul": "Empurrar, puxar, pernas + superior e inferior",
  bodypart: "Um grupo muscular por dia"
};

/* Day templates: slots in priority order (the list is cut to fit the session length). */
const DAY = {
  fullA: ["Corpo inteiro A", ["squat", "press-h", "pull-v", "hinge", "lateral", "core", "biceps", "triceps"]],
  fullB: ["Corpo inteiro B", ["hinge", "press-v", "pull-h", "lunge", "press-incline", "core", "triceps", "biceps"]],
  fullC: ["Corpo inteiro C", ["squat", "press-incline", "pull-v", "glute", "rear-delt", "calves", "biceps", "triceps"]],
  upperA: ["Superior A", ["press-h", "pull-h", "press-v", "pull-v", "lateral", "triceps", "biceps"]],
  upperB: ["Superior B", ["press-incline", "pull-v", "pull-h", "fly", "rear-delt", "biceps", "triceps"]],
  lowerA: ["Inferior A", ["squat", "hinge", "leg-press", "ham-iso", "calves", "core"]],
  lowerB: ["Inferior B", ["hinge", "lunge", "glute", "quad-iso", "ham-iso", "calves", "core"]],
  push: ["Empurrar (peito, ombros, tríceps)", ["press-h", "press-incline", "press-v", "lateral", "fly", "triceps", "triceps-compound"]],
  pull: ["Puxar (costas, bíceps)", ["pull-v", "pull-h", "pullover", "rear-delt", "biceps", "biceps-hammer", "traps"]],
  legs: ["Pernas", ["squat", "hinge", "leg-press", "quad-iso", "ham-iso", "calves", "core"]],
  chest: ["Peito", ["press-h", "press-incline", "press-chest2", "fly", "fly", "core"]],
  back: ["Costas", ["pull-v", "pull-h", "pull-h", "pullover", "rear-delt", "traps"]],
  legsB: ["Pernas", ["squat", "leg-press", "quad-iso", "ham-iso", "hinge", "calves"]],
  shouldersTri: ["Ombros e tríceps", ["press-v", "lateral", "front-raise", "triceps", "triceps", "triceps-compound"]],
  armsRear: ["Bíceps e posterior de ombro", ["biceps", "biceps-incline", "biceps-hammer", "rear-delt", "rear-delt", "core"]]
};

const SPLIT_DAYS = {
  fullbody: n => (n <= 2 ? ["fullA", "fullB"] : ["fullA", "fullB", "fullC"]).slice(0, n),
  // A 5th day on upper/lower is a lighter full-body session, not a third upper day.
  upperlower: n => (n >= 5 ? ["upperA", "lowerA", "upperB", "lowerB", "fullC"] : ["upperA", "lowerA", "upperB", "lowerB"]),
  ppl: n => (n >= 6 ? ["push", "pull", "legs", "push", "pull", "legs"] : ["push", "pull", "legs"]),
  "ppl-ul": () => ["push", "pull", "legs", "upperA", "lowerB"],
  // Six days of body parts: legs get a second day.
  bodypart: n => (n >= 6 ? ["chest", "back", "legsB", "shouldersTri", "armsRear", "legs"] : ["chest", "back", "legsB", "shouldersTri", "armsRear"])
};

export function defaultSplit(days, level) {
  if (days <= 3) return "fullbody";
  if (days === 4) return "upperlower";
  if (days === 5) return level === "beginner" ? "upperlower" : "ppl-ul";
  return "ppl";
}

/** Which splits make sense for a given number of days. */
export function splitOptions(days) {
  if (days <= 3) return ["fullbody"];
  if (days === 4) return ["upperlower", "fullbody"];
  if (days === 5) return ["ppl-ul", "bodypart", "upperlower"];
  return ["ppl", "bodypart"];
}

/* Sets, reps and rest by goal, level and whether the slot is a compound lift. */
function prescription(slot, goal, level, firstCompound, exercise) {
  const compound = !!(SLOTS[slot] && SLOTS[slot].compound);
  const small = ["lateral", "rear-delt", "calves", "front-raise"].includes(slot);
  const beginner = level === "beginner";
  let sets, reps, rest;
  if (goal === "strength") {
    if (compound && firstCompound) { sets = beginner ? 4 : 5; reps = beginner ? "5–6" : "3–5"; rest = 180 }
    else if (compound) { sets = 3; reps = "6–8"; rest = 150 }
    else { sets = 3; reps = "8–12"; rest = 75 }
  } else if (goal === "fatloss") {
    sets = compound ? 3 : beginner ? 2 : 3;
    reps = compound ? "8–12" : small ? "15–20" : "12–15";
    rest = compound ? 90 : 45;
  } else if (goal === "health") {
    sets = compound ? 3 : 2;
    reps = compound ? "10–12" : "12–15";
    rest = compound ? 90 : 60;
  } else {
    sets = compound ? (beginner ? 3 : 4) : 3;
    reps = compound ? (firstCompound ? "6–10" : "8–12") : small ? "12–20" : "10–15";
    rest = compound ? (firstCompound ? 150 : 120) : 60;
  }
  if (slot === "core") { sets = beginner ? 2 : 3; reps = exercise && exercise.timed ? "30–45 s" : "10–15"; rest = 45 }
  if (exercise && exercise.timed && slot !== "core") reps = "30–60 s";
  return { sets, reps, rest };
}

/** Minutes an exercise takes: ~40 s per set of work plus the rest. */
const minutesFor = p => (p.sets * (40 + p.rest)) / 60;

function available(e, equipment, limitations) {
  return e.needs.every(n => equipment.has(n)) && !e.avoid.some(a => limitations.has(a));
}

/** Ranked candidates for a slot (best first). */
export function candidates(slot, { equipment, limitations = new Set(), level = "intermediate", used = new Set(), dayUsed = new Set() }) {
  const eq = equipment instanceof Set ? equipment : new Set(equipment);
  const lim = limitations instanceof Set ? limitations : new Set(limitations);
  const maxLevel = level === "beginner" ? 1 : level === "intermediate" ? 2 : 3;
  // With real weights around, band and body-weight versions are a last resort.
  const wellEquipped = ["dumbbells", "machines", "cable", "barbell"].some(k => eq.has(k));
  const light = e => e.needs.every(n => n === "bands" || n === "bench");
  // Score = position inside the slot's list (preference order)
  //   + 10 when the exercise is harder than the person's level (used only when nothing else fits)
  //   + 6 when the slot is a secondary use of the exercise (e.g. chin-ups for biceps)
  //   + 1.5 when it is already in the program elsewhere (variety, but never at the cost of quality)
  return EXERCISES
    .filter(e => e.slots.includes(slot))
    .map((e, rank) => ({ e, rank }))
    .filter(({ e }) => available(e, eq, lim) && !dayUsed.has(e.id))
    .map(({ e, rank }) => ({ e, score: rank + (e.level > maxLevel ? 10 : 0) + (e.slots[0] !== slot ? 6 : 0) + (used.has(e.id) ? 1.5 : 0) + (wellEquipped && light(e) ? 2.5 : 0) }))
    .sort((a, b) => a.score - b.score)
    .map(c => c.e);
}

function pick(slot, ctx, filledSlots = new Set()) {
  let s = slot;
  for (let hops = 0; s && hops < 3; hops++) {
    // A fallback slot already trained today adds a weaker copy of the same job: skip it instead.
    if (hops > 0 && filledSlots.has(s)) return null;
    const c = candidates(s, ctx);
    if (c.length) return { exercise: c[0], slot: s };
    s = SLOTS[s] && SLOTS[s].fallback;
  }
  return null;
}

export function buildDay(key, opts, used = new Set()) {
  const [name, slots] = DAY[key];
  const budget = Math.max(20, (opts.minutes || 60) - 6); // ~6 min of warm-up
  const dayUsed = new Set();
  const filledSlots = new Set();
  const exercises = [];
  let time = 0, firstCompoundDone = false;
  for (const slot of slots) {
    const hit = pick(slot, { ...opts, used, dayUsed }, filledSlots);
    if (!hit) continue;
    const isCompound = !!(SLOTS[hit.slot] && SLOTS[hit.slot].compound);
    // The heavy "first lift" prescription only suits loaded, two-legged/two-armed lifts.
    const heavyOk = isCompound && !firstCompoundDone && !hit.exercise.uni && hit.exercise.needs.length > 0;
    const p = prescription(hit.slot, opts.goal, opts.level, heavyOk, hit.exercise);
    const t = minutesFor(p);
    if (exercises.length >= 3 && time + t > budget) continue; // keep at least 3, then fit the time
    if (heavyOk) firstCompoundDone = true;
    time += t;
    filledSlots.add(hit.slot);
    dayUsed.add(hit.exercise.id);
    used.add(hit.exercise.id);
    exercises.push({ id: hit.exercise.id, name: hit.exercise.name, slot: hit.slot, sets: p.sets, reps: p.reps, rest: p.rest });
  }
  return { name, key, minutes: Math.round(time + 6), exercises };
}

/**
 * Generates a full program.
 * opts: { days, minutes, goal, level, split?, equipment: Set|array, limitations: Set|array }
 */
export function generateProgram(opts) {
  const days = Math.min(6, Math.max(1, Number(opts.days) || 3));
  const level = opts.level || "intermediate";
  const split = opts.split && splitOptions(days).includes(opts.split) ? opts.split : defaultSplit(days, level);
  const ctx = {
    goal: opts.goal || "muscle", level, minutes: Number(opts.minutes) || 60,
    equipment: new Set(opts.equipment || []), limitations: new Set(opts.limitations || [])
  };
  const used = new Set();
  // One template per training day; a short rotation repeats from the start (A, B, C, A…).
  const base = SPLIT_DAYS[split](days);
  const keys = Array.from({ length: days }, (_, i) => base[i % base.length]);
  const plan = keys.map(k => buildDay(k, ctx, used));
  const notes = [];
  if (ctx.goal === "fatloss") notes.push("Adicione 10 a 20 minutos de cardio leve no fim de 2 ou 3 treinos, e procure fazer 8 a 10 mil passos por dia.");
  if (level === "beginner") notes.push("Nas primeiras 2 semanas usa cargas leves e foque na técnica; o app sugere quando subir.");
  if (ctx.limitations.size) notes.push("Deixei de fora exercícios que costumam incomodar as zonas que indicou. Se algo doer, troque.");
  return { split, splitName: SPLITS[split], days: plan, notes };
}

/** Alternatives to swap an exercise for, respecting the same slot and the available equipment. */
export function alternatives(exerciseIdOrSlot, { equipment, limitations = [], level = "advanced", exclude = [] }) {
  const ex = EXERCISE_BY_ID[exerciseIdOrSlot];
  const slot = ex ? ex.slots[0] : exerciseIdOrSlot;
  return candidates(slot, { equipment, limitations, level, dayUsed: new Set([...(ex ? [ex.id] : []), ...exclude]) });
}

/**
 * Adapts a planned day to a different place (e.g. training at home today):
 * each exercise is replaced by the best alternative for the same slot with that equipment.
 */
export function adaptDay(day, { equipment, limitations = [], level = "intermediate" }) {
  const dayUsed = new Set();
  const exercises = [];
  for (const item of day.exercises || []) {
    const original = EXERCISE_BY_ID[item.id] || null;
    const slot = item.slot || (original && original.slots[0]);
    if (!slot) { exercises.push(item); continue }
    if (original && original.needs.every(n => new Set(equipment).has(n))) { dayUsed.add(original.id); exercises.push(item); continue }
    const hit = pick(slot, { equipment, limitations, level, used: new Set(), dayUsed });
    if (!hit) continue;
    dayUsed.add(hit.exercise.id);
    exercises.push({ ...item, id: hit.exercise.id, name: hit.exercise.name, slot: hit.slot, adaptedFrom: item.name });
  }
  return { ...day, exercises };
}

/** Estimated session length for a day already in the plan. */
export function dayMinutes(day) {
  return Math.round(6 + (day.exercises || []).reduce((a, e) => a + minutesFor({ sets: Number(e.sets) || 3, rest: Number(e.rest) || 90 }), 0));
}

/** Slots that work the same muscles: the exercise's own, their fallbacks and the slots that fall back to them. */
function relatedSlots(slots) {
  const set = new Set(slots);
  for (const s of slots) { const f = SLOTS[s] && SLOTS[s].fallback; if (f) set.add(f) }
  for (const [k, v] of Object.entries(SLOTS)) if (v.fallback && slots.includes(v.fallback)) set.add(k);
  return set;
}

/**
 * Everything that can replace an exercise in the middle of a workout (machine taken):
 * same movement first (shares a slot), then the same muscles (related slots), with the
 * available equipment. Harder or limitation-unfriendly exercises are left out.
 */
export function swapOptions(exerciseId, { equipment, limitations = [], exclude = [] }) {
  const ex = EXERCISE_BY_ID[exerciseId];
  if (!ex) return { same: [], muscle: [] };
  const eq = new Set(equipment), lim = new Set(limitations), skip = new Set([ex.id, ...exclude]);
  const ok = e => !skip.has(e.id) && available(e, eq, lim);
  const same = EXERCISES.filter(e => ok(e) && e.slots.some(s => ex.slots.includes(s)));
  const sameIds = new Set(same.map(e => e.id));
  const rel = relatedSlots(ex.slots);
  const muscle = EXERCISES.filter(e => ok(e) && !sameIds.has(e.id) && e.slots.some(s => rel.has(s)));
  return { same, muscle };
}
