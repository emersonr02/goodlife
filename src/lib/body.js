// Body profile: turns a few answers (sex, age, height, weight, goal) into everything else.
import { ageFrom, dayKey } from "./dates.js";
import { dailyTargets } from "./nutrition.js";

export const BODY_GOALS = [
  ["lose", "Perder gordura", "Baixar peso mantendo o músculo"],
  ["recomp", "Definir", "Perder gordura e ganhar músculo devagar"],
  ["maintain", "Manter", "Ficar como estou, com mais saúde"],
  ["gain", "Ganhar músculo", "Subir de peso com treino"]
];
export const PACES = {
  lose: [["slow", "Devagar", 0.25], ["normal", "Normal", 0.5], ["fast", "Rápido", 0.75]],
  gain: [["slow", "Devagar", 0.15], ["normal", "Normal", 0.25], ["fast", "Rápido", 0.4]]
};
export const DIET_STYLES = [
  ["balanced", "Equilibrada", "De tudo um pouco", 0.45],
  ["moderate", "Menos carboidratos", "Cortar farinhas e açúcares", 0.3],
  ["lowcarb", "Pouco hidrato", "Low-carb, sem ser keto", 0.2],
  ["vegetarian", "Vegetariana", "Sem carne nem peixe", 0.45]
];

export const bmi = (kg, cm) => (kg && cm ? kg / Math.pow(cm / 100, 2) : null);

/** Weight range for a healthy BMI (18.5 to 24.9) at this height. */
export function healthyRange(cm) {
  if (!cm) return null;
  const h2 = Math.pow(cm / 100, 2);
  return { min: Math.round(18.5 * h2 * 2) / 2, max: Math.round(24.9 * h2 * 2) / 2 };
}

/** A sensible default target for the chosen goal. */
export function suggestTarget(kg, cm, goal) {
  const r = healthyRange(cm);
  if (!kg || !r) return kg || null;
  const half = v => Math.round(v * 2) / 2;
  if (goal === "lose") return half(Math.max(r.min + 2, Math.min(kg * 0.92, Math.max(r.max, kg * 0.9))));
  if (goal === "recomp") return half(Math.max(r.min, kg * 0.96));
  if (goal === "gain") return half(Math.min(r.max + 3, kg * 1.06));
  return half(kg);
}

/** Daily calorie gap (positive = deficit) for a goal and pace. */
export function energyGap(goal, pace = "normal") {
  if (goal === "maintain") return 0;
  if (goal === "recomp") return 300;
  const list = PACES[goal === "gain" ? "gain" : "lose"];
  const p = (list.find(x => x[0] === pace) || list[1])[2];
  const kcal = Math.round((p * 7700) / 7 / 50) * 50; // 7700 kcal ≈ 1 kg of body fat
  return goal === "gain" ? -kcal : kcal;
}

/** When the target weight should be reached at the chosen pace. */
export function targetDate(kg, target, goal, pace = "normal", from = new Date()) {
  if (!kg || !target || goal === "maintain" || goal === "recomp") return null;
  const list = PACES[goal === "gain" ? "gain" : "lose"];
  const perWeek = (list.find(x => x[0] === pace) || list[1])[2];
  const weeks = Math.ceil(Math.abs(kg - target) / perWeek);
  const d = new Date(from); d.setDate(d.getDate() + weeks * 7);
  return { weeks, date: dayKey(d) };
}

export const proteinPerKgFor = goal => ({ lose: 2, recomp: 2, gain: 1.8, maintain: 1.6 }[goal] || 1.8);
export const carbShareFor = style => (DIET_STYLES.find(d => d[0] === style) || DIET_STYLES[1])[3];

/** Fills the derived numbers of a profile from the answers. */
export function deriveProfile(p) {
  return {
    ...p,
    deficit: energyGap(p.goal, p.pace),
    proteinPerKg: proteinPerKgFor(p.goal),
    carbShare: carbShareFor(p.dietStyle)
  };
}

/** Plain-language summary of the targets with the number of meals. */
export function nutritionSummary(profile, kg) {
  const t = dailyTargets(deriveProfile(profile), kg);
  if (!t) return null;
  const meals = Math.max(2, Number(profile.mealsPerDay) || 4);
  return { ...t, meals, proteinPerMeal: Math.round(t.protein / meals), age: ageFrom(profile.birthDate) };
}

/** Bedtime for a wake-up time and the hours of sleep wanted (plus 15 min to fall asleep). */
export function bedtimeFor(wake = "07:00", hours = 7.5) {
  // A cleared time field or a missing number falls back to the defaults instead of "NaN:NaN".
  const hit = String(wake || "").match(/^(\d{1,2}):(\d{2})/);
  const [h, m] = hit ? [Number(hit[1]), Number(hit[2])] : [7, 0];
  const sleep = Number(hours) > 0 ? Number(hours) : 7.5;
  let mins = h * 60 + m - Math.round(sleep * 60) - 15;
  mins = ((mins % 1440) + 1440) % 1440;
  return String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
}

/**
 * Weight forecast from the trend of the last weeks (least squares over daily-averaged weights).
 * { perWeek (kg, negative = losing), current (trend value today), eta ("YYYY-MM-DD" when the
 * target is reached at this pace, or null), stalled (under 0.1 kg/week for 3+ weeks while a
 * target is still away), days (span used), points } or null with too little data.
 */
export function weightForecast(weights, target, today, { weeks = 6 } = {}) {
  const day = s => Math.round(new Date(s + "T12:00").getTime() / 864e5);
  const t0 = day(today);
  const pts = (weights || []).filter(w => w && w.date && Number(w.kg) > 0 && day(w.date) > t0 - weeks * 7 && day(w.date) <= t0)
    .map(w => [day(w.date) - t0, Number(w.kg)]);
  if (pts.length < 3) return null;
  const span = Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0]));
  if (span < 10) return null;
  const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  const sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  const slope = sxx ? pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / sxx : 0;
  const current = my - slope * mx;
  const perWeek = Math.round(slope * 7 * 100) / 100;
  const tgt = Number(target) || 0;
  let eta = null;
  if (tgt && Math.abs(current - tgt) >= 0.3 && Math.sign(tgt - current) === Math.sign(slope) && Math.abs(slope) > 1e-4) {
    const days = Math.ceil((tgt - current) / slope);
    if (days > 0 && days < 3 * 365) { const d = new Date(today + "T12:00"); d.setDate(d.getDate() + days); eta = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") }
  }
  // stall: the last three weeks alone barely move
  const recent = pts.filter(p => p[0] > -21);
  let stalled = false;
  if (tgt && Math.abs(current - tgt) >= 1 && recent.length >= 3 && Math.max(...recent.map(p => p[0])) - Math.min(...recent.map(p => p[0])) >= 14) {
    const r = weightForecast(weights, 0, today, { weeks: 3 });
    stalled = !!r && Math.abs(r.perWeek) < 0.1;
  }
  return { perWeek, current: Math.round(current * 10) / 10, eta, stalled, days: span, points: n };
}
