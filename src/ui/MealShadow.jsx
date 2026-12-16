import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useDayNutrition } from "../data/hooks.js";
import { useToast } from "./Toast.jsx";
import { FOODS } from "../catalog/foods.js";
import { FOODS_BR } from "../catalog/foodsBr.js";
import { mealTemplates } from "../lib/meals.js";
import { MEALS, mealForHour, mealLabel } from "../lib/nutrition.js";
import { suggestMeals } from "../lib/suggest.js";
import { num0 } from "../lib/format.js";

const ORDER = MEALS.map(m => m[0]);

/** The next meal of the day still empty, from the current hour on (null when all are done). */
export function nextEmptyMeal(entries, hour = new Date().getHours()) {
  const from = ORDER.indexOf(mealForHour(hour));
  for (const m of ORDER.slice(from)) if (m !== "extra" && !entries.some(e => e.meal === m)) return m;
  return null;
}

function gapText(b) {
  const parts = [];
  if (b.protein >= 5) parts.push(num0(b.protein) + " g de proteína");
  if (b.carbs >= 5) parts.push(num0(b.carbs) + " g de carboidratos");
  parts.push(num0(b.kcal) + " kcal");
  return parts.length > 1 ? parts.slice(0, -1).join(", ") + " e " + parts[parts.length - 1] : parts[0];
}

/**
 * The "shadow" of the next meal: three options that close what is missing, one tap to log.
 * Shown on Hoje and above the empty meal in Comida.
 */
export function MealShadow({ date, meal: fixedMeal = null, compact = false }) {
  const d = useData();
  const toast = useToast();
  const nut = useDayNutrition(date);
  const [busy, setBusy] = useState("");
  const t = nut.targets;
  const meal = fixedMeal || nextEmptyMeal(nut.entries);
  const profile = (d.config && d.config.profile) || {};
  const res = useMemo(() => {
    if (!t || !meal) return null;
    const remaining = { kcal: t.kcal - nut.eaten.kcal, protein: t.protein - nut.eaten.protein, carbs: t.carbs - nut.eaten.carbs, fat: t.fat - nut.eaten.fat };
    return suggestMeals({
      remaining, meal, today: date, foods: [...FOODS, ...FOODS_BR], leftovers: d.leftovers, saved: d.savedMeals,
      templates: mealTemplates(d.foodLog, { today: date, meal, limit: 4 }), lowCarb: Number(profile.carbShare ?? 0.3) <= 0.25
    });
  }, [t, meal, nut.eaten, d.leftovers, d.savedMeals, d.foodLog, date, profile.carbShare]);
  if (!res || !res.options.length) return null;

  async function take(o, i) {
    setBusy(String(i));
    for (const it of o.items) { if (!(await d.add("foodLog", { ...it, date, meal, createdAt: new Date().toISOString() }))) { setBusy(""); return } }
    if (o.leftoverId) {
      const l = d.leftovers.find(x => x.id === o.leftoverId);
      if (l) await d.patch("leftovers/" + l.id, { servingsLeft: Math.max(0, (Number(l.servingsLeft) || 0) - (o.servings || 1)) });
    }
    setBusy("");
    toast(mealLabel(meal) + " registrado: " + o.kcal + " kcal, " + o.protein + " g de proteína.");
  }

  return (
    <section className={"shadow-meal" + (compact ? " compact" : "")} aria-label={"Ideias para o " + mealLabel(meal).toLowerCase()}>
      <div className="sm-head">
        <h2>Para o {mealLabel(meal).toLowerCase()}</h2>
        <p className="muted small">Faltam {gapText(res.budget)}{res.budget.frac < 1 ? " nesta refeição" : ""}.</p>
      </div>
      <ul className="sm-list">
        {res.options.map((o, i) => (
          <li key={o.kind + i}>
            <span className="sm-txt">
              <b>{o.kind === "leftover" ? "Sobras" : o.kind === "usual" ? "Do costume" : "Rápido"}</b>
              <span>{o.text}{o.note ? ". " + o.note : ""}</span>
              <span className="muted small num">{o.kcal} kcal, P {o.protein} g, H {o.carbs} g</span>
            </span>
            <button type="button" className="btn small food" disabled={!!busy} onClick={() => take(o, i)} aria-label={"Registrar: " + o.text}>{busy === String(i) ? "…" : "Registrar"}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
