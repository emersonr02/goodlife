// Sunday review, pre-filled: the week in numbers, what went well, what to adjust,
// and a suggested focus for the next week.
import { completeFoodDays } from "./dayComplete.js";
import { daysIn, parseDay, shiftDay, todayKey } from "./dates.js";
import { budgetAmount, fixedCats } from "./finance.js";
import { dailyTargets, totals } from "./nutrition.js";
import { money, num0, num1 } from "./format.js";

const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

export function weekSummary(d, weekStart, today = todayKey()) {
  const all = Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i));
  const weekEnd = all[6];
  // A week still running is judged on the days that already happened.
  const end = today < weekEnd ? today : weekEnd;
  const days = all.filter(k => k <= end);
  const inWeek = k => k >= weekStart && k <= end;
  const cfg = d.config || {};
  const profile = cfg.profile;

  // training
  const gymDays = cfg.gymDays || [1, 2, 3, 4, 5];
  const trainDates = new Set(d.workouts.filter(w => inWeek(w.date)).map(w => w.date));
  const planned = days.filter(k => gymDays.includes(parseDay(k).getDay()) && (k < today || trainDates.has(k))).length;
  const train = { done: trainDates.size, planned };

  // sleep
  const nights = d.sleep.filter(s => inWeek(s.date));
  const sleep = { nights: nights.length, avg: nights.length ? sum(nights, s => s.hours) / nights.length : 0, short: nights.filter(s => s.hours < 7).length };

  // money (variable spending against a weekly share of the variable budget)
  const fixed = fixedCats(cfg);
  const out = d.tx.filter(t => t.type === "out" && inWeek(t.date) && !fixed.has(t.category));
  const varBudget = sum((cfg.budget || []).filter(b => !b.fixed), budgetAmount);
  const weekBudget = (varBudget * Math.max(1, days.length)) / daysIn(weekStart.slice(0, 7));
  const byCat = {};
  for (const t of out) byCat[t.category] = (byCat[t.category] || 0) + Number(t.amount || 0);
  const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0] || null;
  const money_ = { spent: sum(out, t => t.amount), budget: weekBudget, top: top ? { cat: top[0], amount: top[1] } : null };

  // weight: last weigh-in up to the end of this week vs the last one before the week
  const ws = d.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  const endW = [...ws].reverse().find(w => w.date <= end && w.date >= shiftDay(weekStart, -3)) || null;
  const startW = [...ws].reverse().find(w => w.date < weekStart) || null;
  const weight = { start: startW ? startW.kg : null, end: endW ? endW.kg : null, change: startW && endW && endW !== startW ? Math.round((endW.kg - startW.kg) * 10) / 10 : null };

  // nutrition
  const logged = completeFoodDays(d, [...new Set(d.foodLog.filter(e => inWeek(e.date)).map(e => e.date))]);
  const t = profile && (endW || startW) ? dailyTargets(profile, (endW || startW).kg) : null;
  const avg = f => (logged.length ? sum(logged, k => totals(d.foodLog.filter(e => e.date === k))[f]) / logged.length : 0);
  const food = { days: logged.length, protein: avg("protein"), kcal: avg("kcal"), proteinTarget: t ? t.protein : null, kcalTarget: t ? t.kcal : null };

  // tasks
  // Recurring tasks are never "done": their last completion counts. Late means before today.
  const tasks = {
    done: d.tasks.filter(x => (x.doneAt && inWeek(x.doneAt)) || (!x.done && x.lastDoneAt && inWeek(x.lastDoneAt))).length,
    overdue: d.tasks.filter(x => !x.done && x.due && x.due <= end && x.due < today).length
  };

  // what went well, what to adjust
  const good = [], fix = [];
  // all done is good; one missed out of four or more is fine; anything else needs attention
  if (planned) {
    const ok = train.done >= planned || (planned >= 4 && train.done === planned - 1);
    (ok ? good : fix).push(train.done >= planned ? (planned === 1 ? "Fez o treino previsto." : "Treinou todos os " + planned + " dias previstos.") : "Treinou " + train.done + " de " + planned + (planned === 1 ? " dia previsto." : " dias previstos."));
  }
  if (sleep.nights >= 4) (sleep.avg >= 7 ? good : fix).push("Dormiu em média " + num1(sleep.avg) + " h" + (sleep.short ? " (" + sleep.short + " noites abaixo de 7 h)." : "."));
  if (varBudget && (money_.spent > 0 || days.length >= 5)) (money_.spent <= weekBudget ? good : fix).push("Gastou " + money(money_.spent) + " em gastos variáveis, para " + money(weekBudget) + " previstos" + (days.length < 7 ? " até agora." : " na semana.") + (money_.spent > weekBudget && top ? " O maior foi " + top[0] + "." : ""));
  if (food.days >= 3 && food.proteinTarget) (food.protein >= food.proteinTarget * 0.9 ? good : fix).push("Proteína: média de " + num0(food.protein) + " g para " + food.proteinTarget + " g.");
  if (weight.change !== null && profile && profile.goal === "lose") {
    if (weight.change < 0) good.push("Perdeu " + num1(-weight.change) + " kg.");
    else if (weight.change === 0) good.push("Peso estável.");
    else fix.push("O peso subiu " + num1(weight.change) + " kg.");
  }
  if (tasks.done) good.push(tasks.done + (tasks.done === 1 ? " tarefa feita." : " tarefas feitas."));
  if (tasks.overdue) fix.push(tasks.overdue + (tasks.overdue === 1 ? " tarefa ficou para trás." : " tarefas ficaram para trás."));

  // one focus for next week: the weakest area
  let focus = "";
  if (planned && train.done < planned - 1) focus = "Garantir os " + planned + " treinos, mesmo que alguns sejam curtos.";
  else if (sleep.nights >= 4 && sleep.avg < 7) focus = "Deitar a horas: pelo menos 7 h de sono todas as noites.";
  else if (varBudget && money_.spent > weekBudget * 1.15) focus = "Segurar os gastos variáveis" + (top ? ", sobretudo " + top[0] : "") + ".";
  else if (food.days >= 3 && food.proteinTarget && food.protein < food.proteinTarget * 0.85) focus = "Chegar aos " + food.proteinTarget + " g de proteína por dia.";
  else if (food.days < 3) focus = "Registrar a comida pelo menos 5 dias.";
  else if (tasks.overdue) focus = "Pôr em dia as tarefas atrasadas.";
  else focus = "Manter o ritmo desta semana.";

  return { weekStart, weekEnd, daysCounted: days.length, train, sleep, money: money_, weight, food, tasks, good, fix, focus };
}
