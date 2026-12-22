// Is the food of a day fully logged? Days with a forgotten meal would count as big deficits, so
// averages, the Nutri and the balance only use complete days.
// Complete when: marked complete (by you or by answering the review), or the day was closed
// with food logged, or it has food in the three main meals
// (less the ones this person usually skips).
import { shiftDay } from "./dates.js";

export const MAIN_MEALS = ["breakfast", "lunch", "dinner"];

/**
 * Main meals this person does not have: answered "Não comi" (day marked complete without it) on 3
 * or more of the 30 days before, and logged on fewer days than that. Nobody is asked about them.
 */
export function skippedMeals(d, day) {
  const from = shiftDay(day, -30);
  const byDay = new Map();
  for (const e of d.foodLog || []) if (e.date >= from && e.date < day) byDay.set(e.date, (byDay.get(e.date) || new Set()).add(e.meal));
  const confirmed = (d.closures || []).filter(c => c.foodComplete === true && byDay.has(c.date)).map(c => byDay.get(c.date));
  return MAIN_MEALS.filter(m => {
    const without = confirmed.filter(s => !s.has(m)).length;
    return without >= 3 && [...byDay.values()].filter(s => s.has(m)).length < without;
  });
}

export function foodStatus(d, day) {
  const c = (d.closures || []).find(x => x.date === day);
  if (c && c.foodComplete === true) return { complete: true, why: "marked" };
  if (c && c.foodComplete === false) return { complete: false, why: "marked" };
  const entries = (d.foodLog || []).filter(e => e.date === day);
  if (!entries.length) return { complete: false, why: "empty" };
  if (c && c.food === "logged") return { complete: true, why: "closed" };
  const meals = new Set(entries.map(e => e.meal));
  let missing = MAIN_MEALS.filter(m => !meals.has(m));
  if (missing.length) { const skipped = skippedMeals(d, day); missing = missing.filter(m => !skipped.includes(m)) }
  return missing.length ? { complete: false, why: "missing", missing } : { complete: true, why: "meals" };
}

export const completeFoodDays = (d, days) => days.filter(k => foodStatus(d, k).complete);

/** Writes the mark on the day's closure document (kept with the other end-of-day answers). */
export function markFoodDay(d, day, complete) {
  const c = (d.closures || []).find(x => x.date === day) || { date: day };
  return d.save("closures/" + day, { ...c, foodComplete: complete });
}
