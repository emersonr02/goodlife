// A compact summary of the user's own data for questions to the AI: the last 6 months of money,
// sleep, weight, training and daily food totals. No names, emails or notes beyond the expense note.
import { shiftDay, todayKey } from "./dates.js";
import { workoutKcal } from "./training.js";

export function aiContext(d, today = todayKey(), days = 183) {
  const since = shiftDay(today, -days);
  const inRange = x => x && x.date >= since && x.date <= today;
  const food = new Map();
  for (const e of d.foodLog || []) {
    if (!inRange(e)) continue;
    const t = food.get(e.date) || { kcal: 0, p: 0, c: 0 };
    t.kcal += Number(e.kcal) || 0; t.p += Number(e.protein) || 0; t.c += Number(e.carbs) || 0;
    food.set(e.date, t);
  }
  const profile = (d.config && d.config.profile) || {};
  return {
    today,
    budget: ((d.config && d.config.budget) || []).map(b => ({ cat: b.cat, amount: b.amount, fixed: !!b.fixed })),
    money: (d.tx || []).filter(inRange).map(t => [t.date, t.type, t.category, Number(t.amount) || 0, (t.note || "").slice(0, 40)]),
    moneyColumns: ["date", "type(out=gasto,in=entrada,invest)", "category", "amount", "note"],
    sleep: (d.sleep || []).filter(inRange).map(s => [s.date, s.hours]),
    weight: (d.weights || []).filter(inRange).map(w => [w.date, w.kg]),
    workouts: (d.workouts || []).filter(inRange).map(w => [w.date, w.name || w.planName || "treino", Math.round(workoutKcal(w) || 0)]),
    foodPerDay: [...food.entries()].sort().map(([k, t]) => [k, Math.round(t.kcal), Math.round(t.p), Math.round(t.c)]),
    foodColumns: ["date", "kcal", "protein g", "carbs g"],
    goals: { kcalStyle: profile.carbShare, targetKg: profile.targetKg || null }
  };
}
