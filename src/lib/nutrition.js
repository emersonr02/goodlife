import { ageFrom } from "./dates.js";
import { round2 } from "./format.js";

export const MEALS = [
  ["breakfast", "Café da manhã"],
  ["lunch", "Almoço"],
  ["snack", "Lanche"],
  ["dinner", "Jantar"],
  ["extra", "Extras"]
];
export const mealLabel = id => (MEALS.find(m => m[0] === id) || [id, id])[1];

/** Meal suggested for the current hour, so quick add lands in the right place. */
export function mealForHour(h = new Date().getHours()) {
  if (h < 11) return "breakfast";
  if (h < 15) return "lunch";
  if (h < 19) return "snack";
  if (h < 23) return "dinner";
  return "extra";
}

/** Mifflin–St Jeor resting energy (kcal/day). */
export function bmr(profile, weightKg) {
  const age = ageFrom(profile.birthDate);
  const h = Number(profile.heightCm), w = Number(weightKg);
  if (!age || !h || !w) return null;
  const base = 10 * w + 6.25 * h - 5 * age;
  return Math.round(profile.sex === "f" ? base - 161 : base + 5);
}

export const ACTIVITY = [
  [1.2, "Sentado quase todo o dia"],
  [1.35, "Trabalho com algum movimento"],
  [1.5, "De pé ou a andar grande parte do dia"],
  [1.7, "Trabalho físico pesado"]
];

/** Calories of walking: about 0.0005 kcal per step and per kg (0.04 kcal a step at 80 kg). */
export const KCAL_PER_STEP_PER_KG = 0.0005;
export const stepsKcal = (steps, kg) => Math.round((Number(steps) || 0) * KCAL_PER_STEP_PER_KG * (Number(kg) || 70));
const WALKING = /caminh|corrid|correr|trilh|passeio|hike|walk|run/i;

/**
 * What the burn of a day is made of: the workouts logged and the steps from the watch. A walk or
 * run logged as a workout already counts its kcal, so that much is taken off the steps.
 */
export function dayActivity({ workouts = [], steps = [] }, date, kg, workoutKcal) {
  const day = workouts.filter(w => w.date === date);
  const trainKcal = day.reduce((a, w) => a + workoutKcal(w), 0);
  const walkKcal = day.filter(w => WALKING.test(String(w.name || "") + " " + String(w.note || ""))).reduce((a, w) => a + workoutKcal(w), 0);
  const rec = steps.find(x => x.date === date);
  const n = rec ? Number(rec.steps) || 0 : null;
  return { trainKcal, steps: n, stepsKcal: n == null ? null : Math.max(0, stepsKcal(n, kg) - walkKcal) };
}

/**
 * Daily targets. Without steps: resting energy × the activity factor chosen in setup, plus the
 * workouts. With steps: resting energy × 1.2 (a still day) + the kcal of the steps + the workouts;
 * while the day is still going (partial), never below the estimate with the chosen factor.
 * Intake target = burn − planned deficit.
 */
export function dailyTargets(profile, weightKg, trainingKcal = 0, { stepsKcal: walk = null, partial = false } = {}) {
  if (!profile) return null;
  const b = bmr(profile, weightKg);
  if (!b) return null;
  const factor = Number(profile.activity) || 1.35;
  const fixed = Math.round(b * factor);
  const still = Math.round(b * 1.2);
  const withSteps = walk == null ? null : still + Math.round(walk);
  const base = withSteps == null ? fixed : partial ? Math.max(fixed, withSteps) : withSteps;
  const burn = base + Math.round(trainingKcal || 0);
  const deficit = Number(profile.deficit ?? 500);
  const kcal = Math.max(Math.round(b * 1.1), burn - deficit);
  const w = Number(weightKg);
  const protein = Math.round(w * (Number(profile.proteinPerKg) || 2));
  const carbShare = Number(profile.carbShare ?? 0.3);
  const carbs = Math.round((kcal * carbShare) / 4);
  const fat = Math.max(0, Math.round((kcal - protein * 4 - carbs * 4) / 9));
  const waterMl = Math.round((w * 35) / 250) * 250;
  return { bmr: b, base, burn, kcal, protein, carbs, fat, waterMl, deficit, still, stepsKcal: walk == null ? null : Math.round(walk), fromSteps: withSteps != null && base === withSteps };
}

/** Nutrients for a portion, from values per 100 g. */
export function portion(per100, grams) {
  const f = (Number(grams) || 0) / 100;
  return {
    kcal: Math.round((Number(per100.kcal) || 0) * f),
    protein: round2((Number(per100.protein) || 0) * f),
    carbs: round2((Number(per100.carbs) || 0) * f),
    fat: round2((Number(per100.fat) || 0) * f)
  };
}

export function totals(entries) {
  return entries.reduce((a, e) => ({
    kcal: a.kcal + (Number(e.kcal) || 0),
    protein: a.protein + (Number(e.protein) || 0),
    carbs: a.carbs + (Number(e.carbs) || 0),
    fat: a.fat + (Number(e.fat) || 0)
  }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

/** Normalise an Open Food Facts product into our food shape. */
export function fromOpenFoodFacts(p) {
  if (!p) return null;
  const n = p.nutriments || {};
  let kcal = n["energy-kcal_100g"];
  if (kcal == null && n["energy_100g"] != null) kcal = n["energy_100g"] / 4.184;
  const name = (p.product_name_pt || p.product_name || p.generic_name || "").trim();
  if (!name || kcal == null) return null;
  return {
    name,
    brand: (p.brands || "").split(",")[0].trim(),
    barcode: p.code || "",
    per100: {
      kcal: Math.round(Number(kcal) || 0),
      protein: round2(n.proteins_100g || 0),
      carbs: round2(n.carbohydrates_100g || 0),
      fat: round2(n.fat_100g || 0)
    },
    servingGrams: Number(p.serving_quantity) || null,
    source: "off"
  };
}

const OFF_FIELDS = "code,product_name,product_name_pt,generic_name,brands,nutriments,serving_quantity";

export async function searchFoods(q, signal) {
  const url = "https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=24&lc=pt&cc=pt&fields=" + OFF_FIELDS + "&search_terms=" + encodeURIComponent(q);
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error("search " + r.status);
  const j = await r.json();
  return (j.products || []).map(fromOpenFoodFacts).filter(Boolean);
}

export async function foodByBarcode(code, signal) {
  const r = await fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(code) + ".json?fields=" + OFF_FIELDS, { signal });
  if (!r.ok) return null;
  const j = await r.json();
  return j.status === 1 ? fromOpenFoodFacts(j.product) : null;
}
