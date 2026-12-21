// Is the food of a day fully logged? Days with a forgotten meal would count as big deficits, so
// averages, the Nutri and the balance only use complete days.
// Complete when: marked complete (by you or by answering the review), or the day was closed
// with food logged, or it has food in the three main meals.
export const MAIN_MEALS = ["breakfast", "lunch", "dinner"];

export function foodStatus(d, day) {
  const c = (d.closures || []).find(x => x.date === day);
  if (c && c.foodComplete === true) return { complete: true, why: "marked" };
  if (c && c.foodComplete === false) return { complete: false, why: "marked" };
  const entries = (d.foodLog || []).filter(e => e.date === day);
  if (!entries.length) return { complete: false, why: "empty" };
  if (c && c.food === "logged") return { complete: true, why: "closed" };
  const meals = new Set(entries.map(e => e.meal));
  if (MAIN_MEALS.every(m => meals.has(m))) return { complete: true, why: "meals" };
  return { complete: false, why: "missing", missing: MAIN_MEALS.filter(m => !meals.has(m)) };
}

export const completeFoodDays = (d, days) => days.filter(k => foodStatus(d, k).complete);

/** Writes the mark on the day's closure document (kept with the other end-of-day answers). */
export function markFoodDay(d, day, complete) {
  const c = (d.closures || []).find(x => x.date === day) || { date: day };
  return d.save("closures/" + day, { ...c, foodComplete: complete });
}
