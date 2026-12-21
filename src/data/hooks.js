import { useMemo } from "react";
import { useData } from "./DataContext.jsx";
import { dailyTargets, dayActivity, totals } from "../lib/nutrition.js";
import { todayKey } from "../lib/dates.js";
import { workoutKcal } from "../lib/training.js";
import { trendWeight } from "../lib/weightTrend.js";

/** The weight to use in calculations on a day: the trend, with the last reading kept as `last`. */
export function useTrendWeight(onOrBefore) {
  const { weights } = useData();
  return useMemo(() => {
    const t = trendWeight(weights, onOrBefore);
    return t ? { date: t.lastDate, kg: t.kg, last: t.last } : null;
  }, [weights, onOrBefore]);
}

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
  const weight = useTrendWeight(date);
  return useMemo(() => {
    const entries = d.foodLog.filter(e => e.date === date);
    const eaten = totals(entries);
    const act = dayActivity(d, date, weight && weight.kg, workoutKcal);
    const profile = d.config && d.config.profile;
    const targets = profile && weight ? dailyTargets(profile, weight.kg, act.trainKcal, { stepsKcal: act.stepsKcal, partial: date === todayKey() }) : null;
    const water = d.water.find(w => w.date === date);
    return { entries, eaten, trainKcal: act.trainKcal, steps: act.steps, targets, weight, waterMl: (water && water.ml) || 0 };
  }, [d.foodLog, d.workouts, d.steps, d.config, d.water, weight, date]);
}
