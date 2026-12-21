// Coaching layer: reads the records and returns short, actionable observations, plus the
// four daily rings shown on Hoje. Pure functions, so they are easy to test and cheap to run.
import { completeFoodDays } from "./dayComplete.js";
import { daysIn, parseDay, shiftDay, todayKey, moneyCycle } from "./dates.js";
import { budgetAmount, fixedCats } from "./finance.js";
import { dayActivity, dailyTargets, totals } from "./nutrition.js";
import { workoutKcal } from "./training.js";
import { bedtimeFor } from "./body.js";
import { money, num0, num1 } from "./format.js";

const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const latestWeight = (weights, onOrBefore) => weights.filter(w => !onOrBefore || w.date <= onOrBefore).sort((a, b) => b.date.localeCompare(a.date))[0] || null;

/** Variable budget for the month and how much of it is left per remaining day. */
export function moneyPace(config, tx, today = todayKey()) {
  const cycle = moneyCycle(config, today);
  const fixed = fixedCats(config);
  const varBudget = sum(((config && config.budget) || []).filter(b => !b.fixed), budgetAmount);
  const monthVar = tx.filter(t => t.date >= cycle.start && t.date <= cycle.end && t.type === "out" && !fixed.has(t.category));
  const spent = sum(monthVar, t => t.amount);
  const spentToday = sum(monthVar.filter(t => t.date === today), t => t.amount);
  const day = cycle.day, dim = cycle.days;
  const spentBefore = spent - spentToday;
  const dailyAllowance = Math.max(0, (varBudget - spentBefore) / (dim - day + 1));
  const projected = day > 0 ? (spent / day) * dim : spent;
  return { varBudget, spent, spentToday, dailyAllowance, projected, day, dim, cycle };
}

/** The four rings on Hoje, each 0..1 with a label. */
export function dailyRings(d, today = todayKey()) {
  const date = parseDay(today);
  const gymDays = (d.config && d.config.gymDays) || [1, 2, 3, 4, 5];
  const trained = d.workouts.some(w => w.date === today);
  const isGymDay = gymDays.includes(date.getDay());
  const profile = d.config && d.config.profile;
  const w = latestWeight(d.weights, today);
  const act = dayActivity(d, today, w && w.kg, workoutKcal);
  const trainKcal = act.trainKcal;
  const t = profile && w ? dailyTargets(profile, w.kg, trainKcal, { stepsKcal: act.stepsKcal, partial: true }) : null;
  const eaten = totals(d.foodLog.filter(e => e.date === today));
  const pace = moneyPace(d.config, d.tx, today);
  const slept = d.sleep.find(s => s.date === today);
  const sleepTarget = (profile && Number(profile.sleepHours)) || 7.5;
  return [
    { id: "train", label: "Treino", value: trained ? 1 : 0, text: trained ? "Feito" : isGymDay ? "Pendente" : "Descanso", rest: !isGymDay && !trained, hash: "saude" },
    { id: "food", label: "Comida", value: t ? Math.min(1, eaten.kcal / t.kcal) : 0, over: t ? eaten.kcal > t.kcal * 1.05 : false, text: t ? num0(eaten.kcal) + " / " + num0(t.kcal) : num0(eaten.kcal) + " kcal", hash: "nutricao" },
    { id: "money", label: "Dinheiro", value: pace.dailyAllowance ? Math.min(1, pace.spentToday / pace.dailyAllowance) : pace.spentToday ? 1 : 0, over: pace.spentToday > pace.dailyAllowance, text: money(pace.spentToday).replace(/,00\s€/, " €") + " / " + num0(pace.dailyAllowance) + " €", hash: "financas" },
    { id: "sleep", label: "Sono", value: slept ? Math.min(1, slept.hours / sleepTarget) : 0, text: slept ? num1(slept.hours) + " h" : "Por registrar", hash: "saude" }
  ];
}

/** Observations, most important first. Each: { id, tone, title, text, hash? } */
export function insights(d, today = todayKey()) {
  const out = [];
  const add = (o) => out.push(o);
  const cfg = d.config || {};
  const profile = cfg.profile;

  // ---- money ----
  const pace = moneyPace(cfg, d.tx, today);
  if (pace.varBudget > 0 && pace.day >= 5) {
    if (pace.projected > pace.varBudget * 1.05) add({ id: "pace-over", tone: "bad", prio: 9, title: "Ritmo de gastos acima do orçamento", text: "No ritmo atual chega ao fim do mês com " + money(pace.projected) + " em gastos variáveis, para um orçamento de " + money(pace.varBudget) + ". Até lá, o ideal são " + money(pace.dailyAllowance) + " por dia.", hash: "financas" });
    else if (pace.projected < pace.varBudget * 0.85 && pace.day >= 10) add({ id: "pace-good", tone: "good", prio: 4, title: "Está gastando menos do que previu", text: "No ritmo atual sobram cerca de " + money(pace.varBudget - pace.projected) + " no fim do mês. Podem ir para a poupança ou para a wishlist.", hash: "financas" });
  }
  const month = today.slice(0, 7);
  for (const b of cfg.budget || []) {
    if (b.fixed) continue;
    const lim = budgetAmount(b);
    const spent = sum(d.tx.filter(t => t.month === month && t.type === "out" && t.category === b.cat), t => t.amount);
    if (lim > 0 && spent > lim) add({ id: "cat-" + b.cat, tone: "warn", prio: 7, title: b.cat + " já passou o orçamento", text: money(spent) + " gastos para " + money(lim) + " previstos este mês.", hash: "financas" });
  }

  // ---- sleep ----
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(today, -i));
  const sl = d.sleep.filter(s => week.includes(s.date));
  const target = (profile && Number(profile.sleepHours)) || 7;
  const short = sl.filter(s => s.hours < Math.min(7, target));
  if (short.length >= 3) {
    const wake = (profile && profile.wakeTime) || null;
    add({ id: "sleep-short", tone: "warn", prio: 8, title: short.length + " noites com menos de 7 h esta semana", text: "Sono curto trava a perda de gordura e a recuperação do treino." + (wake ? " Para acordar às " + wake + " com " + num1(target) + " h de sono, deite-se às " + bedtimeFor(wake, target) + "." : ""), hash: "saude" });
  } else if (sl.length >= 5 && short.length === 0) add({ id: "sleep-good", tone: "good", prio: 3, title: "Uma semana dormindo bem", text: "Todas as noites registradas tiveram 7 h ou mais.", hash: "saude" });

  // ---- training ----
  const gymDays = cfg.gymDays || [1, 2, 3, 4, 5];
  // Days before the person started using the app (setup or first workout) do not count as missed.
  const firstWo = d.workouts.reduce((m, w) => (!m || w.date < m ? w.date : m), "");
  const started = [firstWo, cfg.setupAt ? String(cfg.setupAt).slice(0, 10) : ""].filter(Boolean).sort()[0] || today;
  const due = week.filter(k => k < today && k >= started && gymDays.includes(parseDay(k).getDay())).length;
  const done = d.workouts.filter(w => week.includes(w.date) && w.date < today).length;
  if (due >= 3 && done < due - 1) add({ id: "train-miss", tone: "warn", prio: 6, title: "Treinou " + done + " de " + due + " dias previstos", text: "Se a semana está apertada, treinos de 30 minutos também contam. Escolha o dia do plano mais importante.", hash: "saude" });
  for (const s of stalledLifts(d.workouts, today)) add({ id: "stall-" + s.name, tone: "info", prio: 5, title: s.name + " parado há " + s.sessions + " treinos", text: "Sempre " + num1(s.kg) + " kg × " + s.reps + ". Experimente baixar 10% e fazer mais uma série, ou troque por uma variante durante 4 semanas.", hash: "saude" });

  // ---- nutrition ----
  const w = latestWeight(d.weights, today);
  if (profile && w) {
    const t = dailyTargets(profile, w.kg);
    const days = completeFoodDays(d, [...new Set(d.foodLog.filter(e => e.date < today && e.date >= shiftDay(today, -7)).map(e => e.date))]);
    if (t && days.length >= 3) {
      const avgP = sum(days, k => totals(d.foodLog.filter(e => e.date === k)).protein) / days.length;
      const avgK = sum(days, k => totals(d.foodLog.filter(e => e.date === k)).kcal) / days.length;
      if (avgP < t.protein * 0.85) add({ id: "protein-low", tone: "warn", prio: 6, title: "Proteína abaixo da meta", text: "Média de " + num0(avgP) + " g por dia para " + t.protein + " g. Um iogurte grego magro ou uma lata de atum no lanche juntam 15 a 25 g.", hash: "nutricao" });
      if (avgK > t.kcal * 1.1) add({ id: "kcal-high", tone: "warn", prio: 5, title: "Calorias acima da meta", text: "Média de " + num0(avgK) + " kcal por dia nos dias registrados, para uma meta de " + num0(t.kcal) + ".", hash: "nutricao" });
    }
  }

  // ---- weight trend ----
  const recent = d.weights.filter(x => x.date >= shiftDay(today, -21)).sort((a, b) => a.date.localeCompare(b.date));
  if (recent.length >= 3 && profile && profile.goal) {
    const first = recent[0], last = recent[recent.length - 1];
    const weeks = Math.max(1, (parseDay(last.date) - parseDay(first.date)) / (7 * 86400000));
    const rate = (last.kg - first.kg) / weeks;
    if (profile.goal === "lose" && rate > 0.1) add({ id: "weight-up", tone: "warn", prio: 6, title: "O peso está subindo", text: "Mais " + num1(rate) + " kg por semana nas últimas semanas. Revise os registros de comida dos fins de semana.", hash: "saude" });
    else if (profile.goal === "lose" && rate < -0.15) add({ id: "weight-down", tone: "good", prio: 4, title: "No bom caminho", text: "Está perdendo cerca de " + num1(-rate) + " kg por semana.", hash: "saude" });
  }

  return out.sort((a, b) => b.prio - a.prio);
}

/** Lifts with 3+ recent sessions at the same top weight and no extra reps. */
export function stalledLifts(workouts, today = todayKey()) {
  const since = shiftDay(today, -35);
  const by = {};
  workouts.filter(w => w.date >= since).sort((a, b) => a.date.localeCompare(b.date)).forEach(w => (w.exercises || []).forEach(e => {
    if (!e.kg) return;
    (by[e.name] = by[e.name] || []).push({ kg: Number(e.kg), reps: Number(e.reps) || 0 });
  }));
  const out = [];
  for (const [name, list] of Object.entries(by)) {
    if (list.length < 3) continue;
    const last3 = list.slice(-3);
    if (last3.every(x => x.kg === last3[0].kg) && last3[2].reps <= last3[0].reps) out.push({ name, kg: last3[0].kg, reps: last3[2].reps, sessions: 3 });
  }
  return out;
}
