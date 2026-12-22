// "Fechar o dia": at night the app proposes what probably happened, from the plan, and one tap
// confirms it. Nothing is saved without that tap, and what is left untouched stays "por
// registar", never zero.
import { shiftDay } from "./dates.js";
import { blocksFor, isSleep } from "./routine.js";
import { gymOff } from "./routineMoves.js";
import { nextPlanDay } from "./training.js";
import { startSession, sessionToWorkout } from "./workoutSession.js";
import { mealTemplates, lastMeal } from "./meals.js";
import { totals, MEALS as MEAL_LIST } from "./nutrition.js";
import { parseDay } from "./dates.js";

const MEALS = MEAL_LIST.map(m => m[0]);

/** The workout the plan had for `day`, as it would be saved if done as planned. */
export function plannedWorkout(d, day, now = new Date()) {
  const cfg = d.config || {};
  const plan = cfg.workoutPlan || [];
  const gymDays = cfg.gymDays || [1, 2, 3, 4, 5];
  const dt = parseDay(day);
  if (!plan.length || !gymDays.includes(dt.getDay()) || gymOff(d.routine, dt)) return null;
  const idx = nextPlanDay(plan, d.workouts || []);
  if (idx < 0 || !(plan[idx].exercises || []).length) return null;
  const gym = blocksFor(d.routine, dt).find(b => b.kind === "gym");
  const minutes = gym ? Math.max(30, ((Number(gym.end.slice(0, 2)) * 60 + Number(gym.end.slice(3))) - (Number(gym.start.slice(0, 2)) * 60 + Number(gym.start.slice(3))) + 1440) % 1440) : 60;
  const start = new Date(now.getTime() - minutes * 60000);
  const s = startSession(plan[idx], idx, d.workouts || [], start);
  s.date = day;
  s.exercises = s.exercises.map(ex => ({ ...ex, sets: ex.sets.map(x => ({ ...x, reps: Number(x.reps) || 10, done: true })) }));
  const lastKg = (d.weights || []).slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const w = sessionToWorkout(s, now, lastKg ? Number(lastKg.kg) : 75, d.workouts || []);
  return { ...w, assumed: true };
}

/** Food proposals for a day with nothing logged: the usual day, or yesterday again. */
export function foodOptions(foodLog, day) {
  const out = [];
  const usual = MEALS.map(m => mealTemplates(foodLog, { today: day, meal: m, limit: 1 })[0]).filter(Boolean);
  if (usual.length) {
    const items = usual.flatMap(t => t.items.map(i => ({ ...i, meal: t.meal })));
    const tot = totals(items);
    out.push({ id: "usual", label: "Dia de sempre", items, kcal: Math.round(tot.kcal), protein: Math.round(tot.protein) });
  }
  const y = shiftDay(day, -1);
  const yItems = MEALS.flatMap(m => { const l = lastMeal(foodLog, m, day, 1); return l && l.date === y ? l.items.map(i => ({ ...i, meal: m })) : [] });
  if (yItems.length) {
    const tot = totals(yItems);
    out.push({ id: "yesterday", label: "Como ontem", items: yItems, kcal: Math.round(tot.kcal), protein: Math.round(tot.protein) });
  }
  return out;
}

/** Everything the closing sheet shows for `day`. */
export function closeDayPlan(d, day, now = new Date()) {
  const trained = (d.workouts || []).find(w => w.date === day) || null;
  const spent = (d.tx || []).filter(t => t.date === day && t.type === "out");
  const food = (d.foodLog || []).filter(e => e.date === day);
  const water = ((d.water || []).find(w => w.date === day) || {}).ml || 0;
  const closed = (d.closures || []).find(c => c.date === day) || null;
  const tomorrow = shiftDay(day, 1);
  return {
    day, closed,
    workout: trained ? { done: trained } : { planned: plannedWorkout(d, day, now) },
    spending: { list: spent, total: spent.reduce((a, t) => a + (Number(t.amount) || 0), 0) },
    food: food.length ? { logged: totals(food) } : { options: foodOptions(d.foodLog || [], day) },
    water,
    tomorrow: { tasks: (d.tasks || []).filter(t => !t.done && t.due === tomorrow) }
  };
}

/** Minute of the day from which the day can be closed: 45 min before bed, not before 20:30. */
export function closingTime(routine, now = new Date()) {
  const night = blocksFor(routine, now).find(b => isSleep(b));
  const bed = night ? Number(night.start.slice(0, 2)) * 60 + Number(night.start.slice(3)) : 23 * 60;
  return Math.max(20 * 60 + 30, bed - 45);
}
