// The morning brief: one short notification at wake-up with what the day holds, so the
// person knows the plan without opening the app (and opens it when something needs a decision).
import { parseDay } from "./dates.js";
import { gymOff } from "./routineMoves.js";
import { dayAgenda } from "./agenda.js";
import { nextPlanDay, cycleWeek } from "./training.js";

const list = xs => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " e " + xs[xs.length - 1]);

/** { wake: "HH:MM", title, body, clash } for one day, or null when there is nothing worth saying. */
export function dayBrief({ routine, events = [], tasks = [], config = {}, workouts = [] }, day) {
  const ag = dayAgenda({ routine, events, tasks, config }, day);
  const parts = [];
  const plan = config.workoutPlan || [];
  const gymDays = config.gymDays || [1, 2, 3, 4, 5];
  const gym = ag.items.find(i => i.kind === "block" && i.block === "gym");
  const clash = ag.clashes.find(c => c.kind === "gym");
  if (plan.length && gymDays.includes(parseDay(day).getDay()) && !gymOff(routine, parseDay(day)) && !workouts.some(w => w.date === day)) {
    const name = (plan[Math.max(0, nextPlanDay(plan, workouts))] || {}).name;
    const cw = cycleWeek(config, day);
    parts.push("Treino" + (name ? " de " + name : "") + (gym ? " às " + gym.start : "") + (cw.on && cw.type !== "volume" ? " (" + cw.name.toLowerCase() + ")" : ""));
  }
  const evs = ag.items.filter(i => i.kind === "event");
  if (evs.length === 1) parts.push(evs[0].title + " às " + evs[0].start);
  else if (evs.length > 1) parts.push(evs.length + " compromissos, o primeiro às " + evs[0].start);
  const due = tasks.filter(t => !t.done && t.due === day);
  if (due.length === 1) parts.push("tarefa: " + due[0].title);
  else if (due.length > 1) parts.push(due.length + " tarefas");
  const dom = Number(day.slice(8, 10));
  const pays = (config.budget || []).filter(b => b.fixed && Number(b.payDay) === dom).map(b => b.cat);
  if (pays.length) parts.push("pagar " + list(pays));
  if (!parts.length) return null;
  let body = parts.map((p, i) => (i ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(". ") + ".";
  if (clash) body = clash.item.title + " coincide com o treino: abra a Avida para o mudar. " + body;
  return { wake: ag.wake, title: clash ? "Hoje há um conflito na agenda" : "O seu dia", body, clash: !!clash };
}
