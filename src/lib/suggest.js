// The "shadow" of the next meal: three simple options that close what is missing in the day.
// No AI: it starts from leftovers and meals you already eat, and only then from simple
// combinations of 2–3 foods of the Portuguese catalogue, scaled to household portions.
import { MEALS } from "./nutrition.js";
import { round2 } from "./format.js";
import { freshLeftovers, leftoverEntry, savedMealItems } from "./recipes.js";

/** How much of the day each meal usually takes. */
const SHARE = { breakfast: 0.25, lunch: 0.35, snack: 0.12, dinner: 0.3, extra: 0.08 };

/**
 * What this meal should bring: the remaining of the day split between this meal and the ones
 * still to come, by their usual share. The last meal of the day gets everything left.
 */
export function mealBudget(remaining, meal) {
  const order = MEALS.map(m => m[0]).filter(m => m !== "extra");
  const i = order.indexOf(meal);
  const later = i < 0 ? [meal] : order.slice(i);
  const total = later.reduce((a, m) => a + SHARE[m], 0) || 1;
  const frac = i < 0 || later.length === 1 ? 1 : SHARE[meal] / total;
  const pos = x => Math.max(0, Number(x) || 0);
  return { kcal: Math.round(pos(remaining.kcal) * frac), protein: Math.round(pos(remaining.protein) * frac), carbs: Math.round(pos(remaining.carbs) * frac), fat: Math.round(pos(remaining.fat) * frac), frac };
}

// Simple combinations: [protein food, its unit grams (eggs come whole), carb food or null, side or null].
const COMBOS = {
  breakfast: [["greek-yogurt-light", 0, "oats", null], ["egg", 55, "bread-sliced", null], ["skyr", 0, "banana", null], ["cottage", 0, "bread-sliced", null]],
  snack: [["greek-yogurt-light", 0, "oats", null], ["skyr", 0, "apple", null], ["ham-turkey", 0, "bread-sliced", null], ["cottage", 0, "banana", null]],
  lunch: [["chicken-breast-grilled", 0, "rice-cooked", "salad-mix"], ["hake", 0, "potato-boiled", "salad-mix"], ["tuna-water", 0, "chickpeas", "salad-mix"], ["turkey-breast", 0, "sweet-potato", "salad-mix"], ["beef-mince-5", 0, "pasta-cooked", null]],
  dinner: [["egg", 55, null, "fresh-cheese", "salad-mix"], ["chicken-breast-grilled", 0, "rice-cooked", "salad-mix"], ["hake", 0, "potato-boiled", "veg-soup"], ["tuna-water", 0, "chickpeas", "salad-mix"], ["turkey-breast", 0, "sweet-potato", "salad-mix"]],
  extra: [["greek-yogurt-light", 0, null, null], ["skyr", 0, null, null], ["ham-turkey", 0, null, null]]
};

const round10 = g => Math.max(10, Math.round(g / 10) * 10);
const nutr = (food, grams) => {
  const f = grams / 100, p = food.per100;
  return { name: food.name, brand: "", foodId: food.id, grams, kcal: Math.round(p.kcal * f), protein: round2(p.protein * f), carbs: round2(p.carbs * f), fat: round2(p.fat * f) };
};
const sum = items => items.reduce((a, e) => ({ kcal: a.kcal + e.kcal, protein: a.protein + e.protein, carbs: a.carbs + e.carbs, fat: a.fat + e.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });

/** Grams of a food: in whole units when it has them (eggs), otherwise to 10 g, within limits. */
function amount(food, grams, unit, min, max) {
  const g = Math.min(max, Math.max(min, grams));
  if (unit) return Math.max(1, Math.round(g / unit)) * unit;
  const portion = (food.portions || []).find(p => Math.abs(p.grams - g) / Math.max(g, 1) < 0.15);
  return portion ? portion.grams : round10(g);
}

/** One combination scaled to the budget: protein first, then carbs, never past the calories. */
function scaleCombo(combo, budget, byId, lowCarb) {
  const [pid, unit, cid, ...sides] = combo;
  const pf = byId(pid), cf = cid ? byId(cid) : null;
  if (!pf) return null;
  const sideItems = sides.filter(Boolean).map(byId).filter(Boolean).map(f => nutr(f, (f.portions && f.portions[0] && f.portions[0].grams) || 100));
  const sideT = sum(sideItems);
  let carbG = 0;
  if (cf) {
    const carbWant = Math.max(0, budget.carbs * (lowCarb ? 0.6 : 1) - sideT.carbs);
    carbG = carbWant > 5 ? amount(cf, (carbWant / Math.max(1, cf.per100.carbs)) * 100, 0, 30, 250) : 0;
  }
  const carbItem = cf && carbG ? nutr(cf, carbG) : null;
  const protWant = Math.max(8, budget.protein - sideT.protein - (carbItem ? carbItem.protein : 0));
  let pg = amount(pf, (protWant / Math.max(1, pf.per100.protein)) * 100, unit, unit || 60, unit ? unit * 4 : 250);
  let items = [nutr(pf, pg), ...(carbItem ? [carbItem] : []), ...sideItems];
  // over the calories: trim the carbs first, then the protein
  for (let k = 0; k < 6 && budget.kcal > 0 && sum(items).kcal > budget.kcal * 1.12; k++) {
    if (carbItem && items[1] && items[1].grams > 40) items[1] = nutr(cf, round10(items[1].grams * 0.75));
    else if (pg > (unit || 60)) { pg = unit ? pg - unit : round10(pg * 0.8); items[0] = nutr(pf, pg) }
    else break;
  }
  return items;
}

function score(t, budget) {
  const dp = Math.abs(t.protein - budget.protein) / Math.max(10, budget.protein);
  const dc = Math.abs(t.carbs - budget.carbs) / Math.max(15, budget.carbs);
  const over = budget.kcal > 0 ? Math.max(0, t.kcal - budget.kcal) / budget.kcal : 0;
  return dp * 2 + dc + over * 3;
}

const option = (kind, title, items, extra = {}) => {
  const t = sum(items);
  return { kind, title, items, kcal: Math.round(t.kcal), protein: Math.round(t.protein), carbs: Math.round(t.carbs), fat: Math.round(t.fat), ...extra };
};
const describe = items => items.map(i => (i.servings ? (i.servings === 1 ? "1 dose de " : i.servings + " doses de ") + i.name.toLowerCase() : i.grams + " g de " + i.name.toLowerCase())).join(", ");

/**
 * Up to three different options for `meal`: one from leftovers, one "do costume" (saved meals
 * and meals that repeat) and quick combinations, each scaled to what the meal should bring.
 * foods: the catalogue (and the user's foods), used to find the combination foods by id.
 */
export function suggestMeals({ remaining, meal, today, foods = [], leftovers = [], saved = [], templates = [], lowCarb = false, limit = 3 }) {
  const budget = mealBudget(remaining, meal);
  if (budget.kcal < 120 && budget.protein < 8) return { budget, options: [] };
  const ids = new Map(foods.map(f => [f.id, f]));
  const byId = id => ids.get("pt-" + id) || ids.get(id) || null;
  const out = [];

  const left = freshLeftovers(leftovers, today)[0];
  if (left) {
    const k = left.dose.protein > 0 && budget.protein / left.dose.protein >= 1.6 ? 2 : 1;
    const items = [leftoverEntry(left, k)];
    out.push(option("leftover", "Sobras de " + left.name.toLowerCase(), items, { note: left.servingsLeft + (left.servingsLeft === 1 ? " dose guardada" : " doses guardadas"), leftoverId: left.id, servings: k }));
  }

  const usual = [
    ...saved.filter(s => !s.meal || s.meal === meal).map(s => ({ title: s.name, items: savedMealItems(s) })),
    ...templates.filter(t => t.meal === meal).map(t => ({ title: "O " + (t.label.length > 40 ? "do costume" : t.label.toLowerCase()), items: t.items }))
  ].map(u => {
    const t = sum(u.items);
    // scale between half and one and a half to fit the protein of this meal
    const k = t.protein > 0 ? Math.min(1.5, Math.max(0.5, Math.round((budget.protein / t.protein) * 4) / 4)) : 1;
    const items = k === 1 ? u.items : u.items.map(i => ({ ...i, grams: Math.round((i.grams || 0) * k), kcal: Math.round(i.kcal * k), protein: round2(i.protein * k), carbs: round2(i.carbs * k), fat: round2(i.fat * k) }));
    return option("usual", u.title, items);
  }).sort((a, b) => score(a, budget) - score(b, budget));
  if (usual[0]) out.push(usual[0]);

  const combos = (COMBOS[meal] || COMBOS.lunch)
    .map(c => scaleCombo(c, budget, byId, lowCarb)).filter(Boolean)
    .map(items => option("quick", describe(items.slice(0, 2)), items))
    .sort((a, b) => score(a, budget) - score(b, budget));
  for (const c of combos) {
    if (out.length >= limit) break;
    if (!out.some(o => o.items[0].foodId === c.items[0].foodId)) out.push(c);
  }
  return { budget, options: out.slice(0, limit).map(o => ({ ...o, text: o.kind === "quick" ? describe(o.items) : o.title })) };
}
