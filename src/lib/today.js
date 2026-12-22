// The action stack on Hoje: the few things worth doing now, each with a one-tap answer.
// Rules are deliberately quiet: at most a handful of cards, only when they are timely.
import { dayKey, daysIn, mondayOf, shiftDay } from "./dates.js";
import { blocksFor, isSleep } from "./routine.js";
import { gymOff } from "./routineMoves.js";
import { billForTask } from "./bills.js";
import { duePayments, expectedIncome } from "./forecast.js";
import { nextPlanDay, workoutKcal } from "./training.js";
import { dayActivity, dailyTargets, totals } from "./nutrition.js";
import { proteinOptions } from "../catalog/foods.js";
import { money, num0, num1, numH } from "./format.js";

const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0) };

/** Minutes the routine counts to fall asleep (see bedtimeFor): in bed is not asleep. */
const FALL_ASLEEP = 15;

/**
 * Hours of sleep the routine plans for the night that ended on `day` (from the previous day's
 * "Dormir" block), less the time to fall asleep. Measured on the clock, so the nights when
 * the time changes (end of March and of October in Portugal) are an hour shorter or longer.
 */
export function plannedSleep(routineDoc, day) {
  const prev = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1, 12);
  const block = blocksFor(routineDoc, prev).find(b => isSleep(b));
  if (!block) return null;
  const s = toMin(block.start), e = toMin(block.end);
  if (s === e) return null;
  // A block that wraps midnight starts the evening before; one after midnight starts on `day`.
  const bed = new Date(day.getFullYear(), day.getMonth(), day.getDate() - (s > e ? 1 : 0), Math.floor(s / 60), s % 60);
  const wake = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(e / 60), e % 60);
  const mins = Math.round((wake - bed) / 60000);
  const asleep = mins > 3 * FALL_ASLEEP ? mins - FALL_ASLEEP : mins;
  return asleep > 0 ? Math.round((asleep / 60) * 4) / 4 : null;
}

export function todayActions(d, now = new Date(), { max = 5, dismissed = [] } = {}) {
  const cfg = d.config || {};
  const today = dayKey(now);
  const month = today.slice(0, 7);
  const dom = now.getDate();
  const mins = now.getHours() * 60 + now.getMinutes();
  const out = [];
  const push = a => { if (!dismissed.includes(a.id)) out.push(a) };

  // Payments with a pay day: due in the next 3 days, today or late.
  for (const p of duePayments(cfg, d.tx, d.debts || [], today)) {
    push({
      id: "pay-" + p.cat, kind: "pay", prio: p.overdue ? 96 : p.today ? 92 : 62 - p.inDays,
      title: (p.overdue ? "Em atraso: " : "Pagar ") + p.cat,
      detail: money(p.amount) + (p.overdue ? ", era para dia " + p.payDay : p.today ? ", hoje" : p.inDays === 1 ? ", amanhã" : ", dia " + p.payDay),
      cta: "Paguei", do: { type: "pay", due: p }
    });
  }

  // Salary not registered after the usual pay day (the 31st is the last day in shorter months).
  if (cfg.salaryDay && dom >= Math.min(Number(cfg.salaryDay), daysIn(month)) && !d.tx.some(t => t.type === "in" && t.month === month)) {
    const inc = expectedIncome(cfg, month);
    if (inc.total > 0) push({
      id: "income", kind: "income", prio: 88, title: "Já recebeu o salário?",
      detail: money(inc.total) + (inc.extras.length ? " com " + inc.extras.map(e => e.label).join(" e ") : ""),
      cta: "Recebi", do: { type: "income", amount: inc.total, category: (cfg.incomeCategories || ["Salário"])[0] }
    });
  }

  // Sleep, in the morning (from half an hour before the planned wake-up), if it is not logged yet.
  // The routine gives a one-tap guess.
  const prevNight = blocksFor(d.routine, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12)).find(b => isSleep(b));
  const wakeMin = prevNight ? toMin(prevNight.end) : 6 * 60;
  if (mins >= Math.min(wakeMin - 30, 10 * 60) && mins < 13 * 60 && !d.sleep.some(s => s.date === today)) {
    const est = plannedSleep(d.routine, now);
    push({
      id: "sleep", kind: "sleep", prio: 80, title: "Como dormiu?",
      detail: est ? "Pela rotina seriam " + numH(est) + " h. Toque para confirmar." : "Registre as horas de sono",
      cta: est ? numH(est) + " h" : "Registrar", do: { type: "sleep", hours: est }
    });
  }

  // Weekly weigh-in, in the morning.
  const lastW = d.weights.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  if (mins < 12 * 60 && (!lastW || lastW.date <= shiftDay(today, -7))) {
    push({
      id: "weight", kind: "weight", prio: 50, title: "Pesagem da semana",
      detail: lastW ? "Última: " + num1(lastW.kg) + " kg" : "Ainda não há peso registrado",
      cta: "Pesar", do: { type: "weight" }
    });
  }

  // Today's workout, more urgent close to the gym time of the routine.
  const plan = cfg.workoutPlan || [];
  const gymDays = cfg.gymDays || [1, 2, 3, 4, 5];
  const idx = plan.length ? nextPlanDay(plan, d.workouts) : -1;
  // A plan day without exercises is nothing to start.
  if (idx >= 0 && (plan[idx].exercises || []).length && gymDays.includes(now.getDay()) && !gymOff(d.routine, now) && !d.workouts.some(w => w.date === today) && mins < 22 * 60) {
    const gym = blocksFor(d.routine, now).find(b => b.kind === "gym");
    const until = gym ? toMin(gym.start) - mins : null;
    push({
      id: "workout", kind: "workout", prio: until !== null && until <= 90 && until >= -90 ? 86 : 70,
      title: "Treino de hoje: " + plan[idx].name,
      detail: (gym ? "Às " + gym.start + ", " : "") + (plan[idx].exercises || []).length + " exercícios",
      cta: "Começar", do: { type: "workout", planDay: idx }
    });
  }

  // Tasks due today or late.
  // tasks that only repeat a bill ("Pagar a prestação…") are already asked by the payment card
  const due = (d.tasks || []).filter(t => !t.done && t.due && t.due <= today && !billForTask(t, cfg));
  if (due.length) {
    const late = due.filter(t => t.due < today).length;
    push({
      id: "tasks", kind: "tasks", prio: late ? 75 : 65,
      title: due.length === 1 ? due[0].title : due.length + " tarefas para hoje",
      detail: late ? (late === 1 ? "1 em atraso" : late + " em atraso") : "Para hoje",
      cta: due.length === 1 ? "Feita" : "Ver", do: due.length === 1 ? { type: "task-done", id: due[0].id } : { type: "tasks" }
    });
  }

  // Food: a nudge to log, then the protein gap late in the day.
  const profile = cfg.profile;
  const w = lastW;
  const act = dayActivity(d, today, w && w.kg, workoutKcal);
  const t = profile && w ? dailyTargets(profile, w.kg, act.trainKcal, { stepsKcal: act.stepsKcal, partial: true }) : null;
  if (t) {
    const eaten = totals(d.foodLog.filter(e => e.date === today));
    const any = d.foodLog.some(e => e.date === today);
    // Only for someone who logs food: no daily nagging for a habit that was never started.
    const habit = d.foodLog.some(e => e.date < today && e.date >= shiftDay(today, -7));
    if (!any && habit && mins >= 14 * 60) push({ id: "food-log", kind: "food", prio: 45, title: "Registre o que comeu hoje", detail: "Meta de " + num0(t.kcal) + " kcal e " + t.protein + " g de proteína", cta: "Registrar", do: { type: "food" } });
    else if (any && mins >= 17 * 60 && eaten.protein < t.protein * 0.6) {
      const missing = Math.round(t.protein - eaten.protein);
      const best = proteinOptions(Math.min(missing, 45))[0];
      push({
        id: "protein", kind: "food", prio: 55, title: "Faltam " + missing + " g de proteína",
        detail: best ? "Por exemplo " + best.grams + " g de " + best.food.name.toLowerCase() : "Veja opções para fechar o dia",
        cta: "Opções", do: { type: "protein", missing }
      });
    }
  }

  // Sunday evening review.
  if (now.getDay() === 0 && mins >= 18 * 60 && !(d.reviews || []).some(r => r.id === mondayOf(now))) {
    push({ id: "review", kind: "review", prio: 84, title: "Revisão da semana", detail: "Já vem preenchida: só confirmar e escolher o foco", cta: "Fazer", do: { type: "review" } });
  }

  return out.sort((a, b) => b.prio - a.prio).slice(0, max);
}
