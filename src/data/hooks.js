import { useMemo } from "react";
import { useData } from "./DataContext.jsx";
import { dailyTargets, totals } from "../lib/nutrition.js";
import { workoutKcal } from "../lib/training.js";

export function useLatestWeight(onOrBefore) {
  const { weights } = useData();
  return useMemo(() => {
    const list = weights.filter(w => !onOrBefore || w.date <= onOrBefore).sort((a, b) => b.date.localeCompare(a.date));
    return list[0] || null;
  }, [weights, onOrBefore]);
}

export function useMonthTx(month) {
  const { tx } = useData();
  return useMemo(() => tx.filter(t => t.month === month), [tx, month]);
}

/** Everything the nutrition screens need for one day. */
export function useDayNutrition(date) {
  const d = useData();
  const weight = useLatestWeight(date);
  return useMemo(() => {
    const entries = d.foodLog.filter(e => e.date === date);
    const eaten = totals(entries);
    const trainKcal = d.workouts.filter(w => w.date === date).reduce((a, w) => a + workoutKcal(w), 0);
    const profile = d.config && d.config.profile;
    const targets = profile && weight ? dailyTargets(profile, weight.kg, trainKcal) : null;
    const water = d.water.find(w => w.date === date);
    return { entries, eaten, trainKcal, targets, weight, waterMl: (water && water.ml) || 0 };
  }, [d.foodLog, d.workouts, d.config, d.water, weight, date]);
}
