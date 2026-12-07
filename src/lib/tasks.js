import { parseDay, dayKey, shiftDay, todayKey, daysIn } from "./dates.js";

export const REPEATS = [["none", "Não repete"], ["daily", "Todos os dias"], ["weekdays", "Dias úteis"], ["weekly", "Todas as semanas"], ["monthly", "Todos os meses"], ["yearly", "Todos os anos"]];
export const repeatLabel = r => (REPEATS.find(x => x[0] === r) || REPEATS[0])[1];

/** Next due date after completing a recurring task (never in the past). */
export function nextDue(due, repeat, from = todayKey()) {
  const base = due || from;
  const step = k => {
    if (repeat === "daily") return shiftDay(k, 1);
    if (repeat === "weekdays") { let n = shiftDay(k, 1); while ([0, 6].includes(parseDay(n).getDay())) n = shiftDay(n, 1); return n }
    if (repeat === "weekly") return shiftDay(k, 7);
    if (repeat === "monthly") {
      const d = parseDay(k), day = Number(k.slice(8, 10));
      const m = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12);
      const mk = m.getFullYear() + "-" + String(m.getMonth() + 1).padStart(2, "0");
      m.setDate(Math.min(day, daysIn(mk)));
      return dayKey(m);
    }
    if (repeat === "yearly") { const d = parseDay(k); d.setFullYear(d.getFullYear() + 1); return dayKey(d) }
    return null;
  };
  let n = step(base), guard = 0;
  while (n && n <= from && guard++ < 2000) n = step(n);
  return n;
}

export function bucket(task, today = todayKey()) {
  if (task.done) return "done";
  if (!task.due) return "someday";
  if (task.due < today) return "overdue";
  if (task.due === today) return "today";
  if (task.due <= shiftDay(today, 7)) return "week";
  return "later";
}

export const BUCKETS = [["overdue", "Atrasadas"], ["today", "Hoje"], ["week", "Próximos 7 dias"], ["later", "Mais tarde"], ["someday", "Sem data"], ["done", "Feitas"]];

/** Update that completes a task: recurring ones move to their next date. */
export function completion(task, today = todayKey()) {
  if (task.repeat && task.repeat !== "none") {
    return { due: nextDue(task.due, task.repeat, today), lastDoneAt: today, doneCount: (Number(task.doneCount) || 0) + 1 };
  }
  return { done: true, doneAt: today };
}
