// Meals that repeat: "o pequeno-almoço de sempre" in one tap, and "repetir ontem".
import { shiftDay, todayKey } from "./dates.js";
import { totals } from "./nutrition.js";

const slug = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const keyOf = e => e.foodId || slug(e.name);
/** An entry without its id and date, ready to log again on another day. */
const asItem = ({ id, date, createdAt, ...rest }) => rest;

function groupByDayMeal(foodLog, since, before) {
  const groups = new Map();
  for (const e of foodLog) {
    if (e.date < since || e.date >= before || !e.meal) continue;
    const k = e.date + "|" + e.meal;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  return groups;
}

/**
 * Meals eaten the same way on two or more days (same foods, any amounts) in the last weeks.
 * The most recent version of each is used, with its amounts.
 */
export function mealTemplates(foodLog, { today = todayKey(), days = 60, min = 2, limit = 6, meal = null } = {}) {
  const groups = groupByDayMeal(foodLog, shiftDay(today, -days), today);
  const bySig = new Map();
  for (const [k, entries] of groups) {
    const [date, m] = k.split("|");
    if (meal && m !== meal) continue;
    const sig = m + "|" + [...new Set(entries.map(keyOf))].sort().join("+");
    const cur = bySig.get(sig) || { meal: m, count: 0, lastDate: "", entries: [] };
    cur.count++;
    if (date > cur.lastDate) { cur.lastDate = date; cur.entries = entries }
    bySig.set(sig, cur);
  }
  return [...bySig.values()]
    .filter(t => t.count >= min)
    .sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate))
    .slice(0, limit)
    .map(t => {
      const items = t.entries.map(asItem);
      const tot = totals(items);
      return { meal: t.meal, count: t.count, lastDate: t.lastDate, items, label: items.map(i => i.name).join(" + "), kcal: Math.round(tot.kcal), protein: Math.round(tot.protein) };
    });
}

/** The last time this meal was logged before a given day (for "Repetir ontem"). */
export function lastMeal(foodLog, meal, before = todayKey(), lookback = 7) {
  const since = shiftDay(before, -lookback);
  let best = "";
  for (const e of foodLog) if (e.meal === meal && e.date < before && e.date >= since && e.date > best) best = e.date;
  if (!best) return null;
  const items = foodLog.filter(e => e.meal === meal && e.date === best).map(asItem);
  const tot = totals(items);
  return { date: best, items, kcal: Math.round(tot.kcal), protein: Math.round(tot.protein) };
}

/**
 * Weekly shopping list from what was actually eaten: foods logged on at least two of the last
 * `days` days, scaled to `weekDays` days. [{ name, grams, count, days }] by how often eaten.
 */
export function shoppingList(foodLog, today, { days = 14, weekDays = 7 } = {}) {
  const from = new Date(today + "T12:00"); from.setDate(from.getDate() - days);
  const fromKey = from.toISOString().slice(0, 10);
  const by = new Map();
  for (const e of foodLog || []) {
    if (!e.date || e.date < fromKey || e.date >= today || !e.name) continue;
    const k = e.name.trim().toLowerCase();
    const x = by.get(k) || { name: e.name.trim(), grams: 0, count: 0, days: new Set() };
    x.grams += Number(e.grams) || 0;
    x.count += Number(e.count) || 0;
    x.days.add(e.date);
    by.set(k, x);
  }
  const loggedDays = new Set((foodLog || []).filter(e => e.date >= fromKey && e.date < today).map(e => e.date)).size || 1;
  const scale = weekDays / loggedDays;
  return [...by.values()].filter(x => x.days.size >= 2)
    .map(x => ({ name: x.name, grams: Math.round((x.grams * scale) / 50) * 50, count: x.count ? Math.ceil(x.count * scale) : 0, days: x.days.size }))
    .sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
}
