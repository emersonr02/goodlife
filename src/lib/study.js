// Studies: subjects (a UFCD or any subject), each with materials, and the work that has a
// date: assignments, tests, worksheets and presentations.
import { shiftDay } from "./dates.js";

export const ITEM_KINDS = {
  trabalho: { name: "Trabalho", verb: "Entrega" },
  prova: { name: "Prova", verb: "Prova" },
  ficha: { name: "Ficha", verb: "Entrega" },
  apresentacao: { name: "Apresentação", verb: "Apresentação" }
};
export const ITEM_STATUS = { todo: "Por fazer", doing: "Em curso", done: "Entregue", graded: "Avaliado" };
export const isOpen = it => it && (it.status || "todo") !== "done" && (it.status || "todo") !== "graded";

/** "UFCD 5414: Programação web" style label for a subject. */
export const subjectLabel = s => (s ? (s.code ? s.code + (s.name ? ": " + s.name : "") : s.name || "Disciplina") : "");

/** Open work by date, with days left (negative when late). */
export function upcoming(items, today, within = 30) {
  const d = x => Math.round((new Date(x + "T12:00") - new Date(today + "T12:00")) / 864e5);
  return (items || []).filter(it => it.due && isOpen(it) && d(it.due) <= within)
    .map(it => ({ ...it, daysLeft: d(it.due) })).sort((a, b) => a.due.localeCompare(b.due) || String(a.time || "").localeCompare(String(b.time || "")));
}

/** Per subject: open and finished work, average grade (0-20), the next date. */
export function subjectStats(subject, items, today) {
  const mine = (items || []).filter(it => it.subjectId === subject.id);
  const graded = mine.filter(it => it.grade !== undefined && it.grade !== "" && !isNaN(Number(it.grade)));
  const w = graded.reduce((a, it) => a + (Number(it.weight) || 1), 0);
  const avg = w ? graded.reduce((a, it) => a + Number(it.grade) * (Number(it.weight) || 1), 0) / w : null;
  const next = upcoming(mine, today, 3650)[0] || null;
  return { total: mine.length, open: mine.filter(isOpen).length, done: mine.filter(it => !isOpen(it)).length, avg: avg == null ? null : Math.round(avg * 10) / 10, next };
}

/**
 * Study dates as agenda events (sourceId "study"): tests at their time (or all day), and
 * deliveries all day. They show in the Agenda, on Hoje, in reminders and in the .ics.
 */
export function studyEvents(items, subjects) {
  const by = new Map((subjects || []).map(s => [s.id, s]));
  return (items || []).filter(it => it.due && isOpen(it)).map(it => {
    const k = ITEM_KINDS[it.kind] || ITEM_KINDS.trabalho;
    const subj = by.get(it.subjectId);
    const title = k.verb + ": " + it.title + (subj ? " (" + (subj.code || subj.name) + ")" : "");
    if (it.time) {
      const [h, m] = it.time.split(":").map(Number);
      const endMin = h * 60 + m + (Number(it.minutes) || 90);
      const end = endMin >= 1440 ? shiftDay(it.due, 1) + "T23:59" : it.due + "T" + String(Math.floor(endMin / 60)).padStart(2, "0") + ":" + String(endMin % 60).padStart(2, "0");
      return { id: "st-" + it.id, sourceId: "study", sourceName: "Estudos", title, start: it.due + "T" + it.time, end, allDay: false, location: it.room || "", busy: true };
    }
    return { id: "st-" + it.id, sourceId: "study", sourceName: "Estudos", title, start: it.due, end: shiftDay(it.due, 1), allDay: true, location: "", busy: false };
  });
}
