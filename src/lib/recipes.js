// Recipes, saved meals and leftovers.
// A recipe is a list of ingredients with grams, the number of doses it makes and, optionally,
// the cooked weight. Logging "1 dose" writes one foodLog entry with the nutrients of a dose.
import { round2 } from "./format.js";
import { shiftDay, todayKey } from "./dates.js";
import { totals } from "./nutrition.js";

const per = (n, grams) => (Number(grams) > 0 ? (Number(n) || 0) / Number(grams) * 100 : 0);

/** Nutrients of one ingredient line ({ grams, per100 } or { kcal, protein, … } already). */
function lineNutrients(it) {
  if (it.per100) {
    const f = (Number(it.grams) || 0) / 100;
    return { kcal: (Number(it.per100.kcal) || 0) * f, protein: (Number(it.per100.protein) || 0) * f, carbs: (Number(it.per100.carbs) || 0) * f, fat: (Number(it.per100.fat) || 0) * f };
  }
  return { kcal: Number(it.kcal) || 0, protein: Number(it.protein) || 0, carbs: Number(it.carbs) || 0, fat: Number(it.fat) || 0 };
}

/** The whole pot: nutrients and raw weight. */
export function recipeTotals(recipe) {
  const items = (recipe && recipe.items) || [];
  const t = items.map(lineNutrients).reduce((a, n) => ({ kcal: a.kcal + n.kcal, protein: a.protein + n.protein, carbs: a.carbs + n.carbs, fat: a.fat + n.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  const rawGrams = items.reduce((a, it) => a + (Number(it.grams) || 0), 0);
  return { ...t, rawGrams };
}

const servingsOf = r => Math.max(1, Number(r && r.servings) || 1);
const potGrams = r => Number(r && r.cookedGrams) > 0 ? Number(r.cookedGrams) : recipeTotals(r).rawGrams;

/** One dose: nutrients (rounded like other foodLog entries) and its weight. */
export function recipeDose(recipe, servings = 1) {
  const t = recipeTotals(recipe), n = servingsOf(recipe), k = (Number(servings) || 1) / n;
  return {
    grams: Math.round(potGrams(recipe) * k),
    kcal: Math.round(t.kcal * k), protein: round2(t.protein * k), carbs: round2(t.carbs * k), fat: round2(t.fat * k)
  };
}

/** Values per 100 g of the cooked dish (per raw weight when the cooked weight is unknown). */
export function recipePer100(recipe) {
  const t = recipeTotals(recipe), g = potGrams(recipe);
  return { kcal: Math.round(per(t.kcal, g)), protein: round2(per(t.protein, g)), carbs: round2(per(t.carbs, g)), fat: round2(per(t.fat, g)) };
}

/** A foodLog entry for `servings` doses of a recipe. */
export function recipeEntry(recipe, servings = 1) {
  const dose = recipeDose(recipe, servings);
  return { name: recipe.name, brand: "", ...dose, servings: Number(servings) || 1, recipeId: recipe.id, foodId: "r" + recipe.id };
}

/** Ingredients from foodLog entries ("guardar este jantar como receita"). */
export function itemsFromEntries(entries) {
  return (entries || []).map(e => {
    const g = Number(e.grams) || 0;
    const per100 = e.per100 || (g > 0 ? { kcal: Math.round(per(e.kcal, g)), protein: round2(per(e.protein, g)), carbs: round2(per(e.carbs, g)), fat: round2(per(e.fat, g)) } : null);
    return per100 ? { name: e.name, foodId: e.foodId || "", grams: g, per100 } : { name: e.name, foodId: e.foodId || "", grams: g, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat };
  });
}

/** Saved meal → foodLog items, scaled (1 = as saved). Drops removed items by index. */
export function savedMealItems(saved, scale = 1, skip = []) {
  return (saved.items || []).filter((_, i) => !skip.includes(i)).map(it => {
    const n = lineNutrients(it), g = Number(it.grams) || 0;
    return { name: it.name, brand: it.brand || "", foodId: it.foodId || "", grams: Math.round(g * scale), kcal: Math.round(n.kcal * scale), protein: round2(n.protein * scale), carbs: round2(n.carbs * scale), fat: round2(n.fat * scale) };
  });
}

export const savedMealTotals = saved => totals(savedMealItems(saved));

/** Leftovers still good to eat: cooked in the last `days` days, with doses left. */
export const LEFTOVER_DAYS = 4;
export function freshLeftovers(leftovers, today = todayKey()) {
  const since = shiftDay(today, -(LEFTOVER_DAYS - 1));
  return (leftovers || []).filter(l => Number(l.servingsLeft) > 0 && l.cookedOn >= since && l.cookedOn <= today)
    .sort((a, b) => a.cookedOn.localeCompare(b.cookedOn));
}

/** A leftover as a foodLog entry (one dose, from the snapshot taken when it was cooked). */
export function leftoverEntry(l, servings = 1) {
  const k = Number(servings) || 1;
  return { name: l.name, brand: "", grams: Math.round((Number(l.dose.grams) || 0) * k), kcal: Math.round(l.dose.kcal * k), protein: round2(l.dose.protein * k), carbs: round2(l.dose.carbs * k), fat: round2(l.dose.fat * k), servings: k, recipeId: l.recipeId || "", foodId: "r" + (l.recipeId || l.id), leftoverId: l.id };
}
