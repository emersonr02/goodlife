import { parseDay, shiftDay, todayKey, daysIn } from "./dates.js";

export const REPEATS = [["none", "Não repete"], ["daily", "Todos os dias"], ["weekdays", "Dias úteis"], ["weekly", "Todas as semanas"], ["monthly", "Todos os meses"], ["yearly", "Todos os anos"]];
export const repeatLabel = r => (REPEATS.find(x => x[0] === r) || REPEATS[0])[1];

/**
 * Next due date after completing a recurring task (never in the past).
 * Monthly and yearly tasks keep their day of the month: a task for the 31st falls on the 30th
 * or the 28th in shorter months and goes back to the 31st after, and one for 29 February
 * falls on the 28th outside leap years. `anchorDay` is that day (see `completion`).
 */
export function nextDue(due, repeat, from = todayKey(), anchorDay) {
  const base = due || from;
  const anchor = Number(anchorDay) || Number(String(base).slice(8, 10));
  const sameDay = (y, m) => {
    const mk = y + "-" + String(m).padStart(2, "0");
    return mk + "-" + String(Math.min(anchor, daysIn(mk))).padStart(2, "0");
  };
  const step = k => {
    if (repeat === "daily") return shiftDay(k, 1);
    if (repeat === "weekdays") { let n = shiftDay(k, 1); while ([0, 6].includes(parseDay(n).getDay())) n = shiftDay(n, 1); return n }
    if (repeat === "weekly") return shiftDay(k, 7);
    const y = Number(k.slice(0, 4)), m = Number(k.slice(5, 7));
    if (repeat === "monthly") return m === 12 ? sameDay(y + 1, 1) : sameDay(y, m + 1);
    if (repeat === "yearly") return sameDay(y + 1, m);
    return null;
  };
  let n = step(base), guard = 0;
  while (n && n <= from && guard++ < 2000) n = step(n);
  return n;
}

/** The day of the month a monthly or yearly task repeats on, kept while its date is not edited. */
function repeatDayOf(task) {
  const day = Number(String(task.due || "").slice(8, 10));
  if (!day) return undefined;
  const kept = Number(task.repeatDay);
  // The saved day still applies when the current date is that day, cut short by a short month.
  if (kept > day && Math.min(kept, daysIn(task.due.slice(0, 7))) === day) return kept;
  return day;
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
    const upd = { due: nextDue(task.due, task.repeat, today, repeatDayOf(task)), lastDoneAt: today, doneCount: (Number(task.doneCount) || 0) + 1 };
    if ((task.repeat === "monthly" || task.repeat === "yearly") && repeatDayOf(task)) upd.repeatDay = repeatDayOf(task);
    return upd;
  }
  return { done: true, doneAt: today };
}
