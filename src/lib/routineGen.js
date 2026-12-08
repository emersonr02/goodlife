// Builds a weekly routine from a handful of answers. Produces the same period shape the app
// already reads ({ id, name, validFrom, validUntil, note, blocks: { weekday, saturday, sunday } }).
import { bedtimeFor } from "./body.js";
import { shiftDay } from "./dates.js";

const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0) };
const toHM = mins => { const v = ((Math.round(mins) % 1440) + 1440) % 1440; return String(Math.floor(v / 60)).padStart(2, "0") + ":" + String(v % 60).padStart(2, "0") };

/**
 * a: {
 *   wake: "06:30", sleepHours: 7.5, weekendWake: "08:30",
 *   work: { label, start, end } | null, commute: minutes,
 *   extra: { label, start, end, until? } | null,        // e.g. an internship after work
 *   evening: { label, minutes } | null,                  // e.g. internship tasks at night
 *   gym: { when: "morning" | "after" | "evening" | "none", minutes },
 *   project: label for weekend personal project time
 * }
 */
export function generateRoutine(a) {
  const withExtra = buildWeekday(a, true);
  const periods = [];
  if (a.extra && a.extra.until) {
    periods.push({ id: "with-extra", name: "Com " + a.extra.label.toLowerCase(), validFrom: "", validUntil: a.extra.until, note: "", blocks: { weekday: withExtra, saturday: saturday(a), sunday: sunday(a, true) } });
    periods.push({ id: "after-extra", name: "Depois de " + a.extra.label.toLowerCase(), validFrom: shiftDay(a.extra.until, 1), validUntil: "", note: "", blocks: { weekday: buildWeekday({ ...a, evening: a.evening && a.evening.keepAfter ? a.evening : null }, false), saturday: saturday(a), sunday: sunday(a, false) } });
  } else {
    periods.push({ id: "main", name: "Rotina", validFrom: "", validUntil: "", note: "", blocks: { weekday: withExtra, saturday: saturday(a), sunday: sunday(a, !!a.extra) } });
  }
  return { periods };
}

/** Bedtime in minutes on the clock of the day that started at `from`: after midnight counts as 24:xx. */
function bedAfter(a, from) {
  const bed = toMin(bedtimeFor(a.wake || "07:00", a.sleepHours || 7.5));
  return bed <= from ? bed + 1440 : bed;
}

function buildWeekday(a, includeExtra) {
  const blocks = [];
  const add = (start, minutes, label, kind) => { blocks.push({ start: toHM(start), end: toHM(start + minutes), label, kind }); return start + minutes };
  const wake = toMin(a.wake || "07:00");
  const bed = bedAfter(a, wake);
  const commute = Number(a.commute) || 0;
  const gym = { ...(a.gym || { when: "none" }) };
  let gymMin = Number(gym.minutes) || 60;
  let t = wake;

  // A morning session must end (with the shower) before leaving for work: shorten it to fit,
  // or move it to after work when there is not even half an hour.
  if (gym.when === "morning" && a.work && a.work.start) {
    const room = toMin(a.work.start) - commute - wake - 45;
    if (room < gymMin) {
      if (room >= 30) gymMin = Math.floor(room / 15) * 15;
      else gym.when = "after";
    }
  }

  if (gym.when === "morning") {
    t = add(t, 15, "Acordar e água", "home");
    t = add(t, gymMin, "Ginásio", "gym");
    t = add(t, 30, "Banho e pequeno-almoço", "home");
  } else {
    t = add(t, 30, "Acordar, água e pequeno-almoço", "home");
  }
  if (a.work && a.work.start) {
    const ws = toMin(a.work.start);
    if (commute && ws - commute >= t) add(ws - commute, commute, "Ir para " + (a.work.place || "o trabalho"), "home");
    t = add(ws, toMin(a.work.end) - ws, a.work.label || "Trabalho", "work");
  }
  if (includeExtra && a.extra && a.extra.start) {
    const es = Math.max(t, toMin(a.extra.start));
    let ee = toMin(a.extra.end);
    if (ee <= toMin(a.extra.start)) ee += 1440; // ends after midnight
    // Work that runs past the whole commitment leaves no block for it.
    if (ee > es) t = add(es, ee - es, a.extra.label, "intern");
  }
  if (gym.when === "after") {
    t = add(t + 15, gymMin, "Ginásio", "gym");
    t += commute ? Math.min(commute, 20) : 0;
  } else if (a.work && commute) {
    t += commute;
  }
  t = add(t, 30, "Chegar a casa e banho", "home");
  t = add(t, 45, "Jantar e preparar o dia seguinte", "home");
  if (gym.when === "evening") t = add(t + 15, gymMin, "Ginásio", "gym");
  const readStart = bed - 35;
  if (includeExtra && a.evening && a.evening.minutes) {
    // Evening tasks never eat into sleep: they shrink to the time left before reading.
    const room = Math.floor(Math.min(a.evening.minutes, readStart - t) / 15) * 15;
    if (room >= 30) t = add(t, room, a.evening.label + (room < a.evening.minutes ? " (máx. " + Math.round(room / 15) * 15 + " min)" : ""), "intern");
  }
  if (readStart - t >= 20) add(t, readStart - t, "Tempo livre", "free");
  // Reading never runs into the time to go to bed.
  if (Math.max(t, readStart) + 20 <= bed) add(Math.max(t, readStart), 20, "Ler 20 minutos, sem ecrãs", "rest");
  add(bed, (wake - bed + 2880) % 1440, "Dormir", "rest");
  return blocks;
}

function saturday(a) {
  const wake = toMin(a.weekendWake || "08:30");
  const b = [];
  const add = (start, minutes, label, kind) => { b.push({ start: toHM(start), end: toHM(start + minutes), label, kind }); return start + minutes };
  let t = add(wake, 60, "Acordar e pequeno-almoço com calma", "home");
  t = add(t, 90, "Compras da semana", "home");
  t = add(t, 120, a.project ? "Projeto pessoal (" + a.project + ")" : "Projeto pessoal", "work");
  t = add(t, 60, "Almoço", "home");
  const bed = toMin("23:30");
  if (bed > t) add(t, bed - t, "Livre", "free");
  add(bed, (wake - bed + 1440) % 1440, "Dormir", "rest");
  return b;
}

function sunday(a, withExtraBlock) {
  const wake = toMin(a.weekendWake || "08:30");
  const b = [];
  const add = (start, minutes, label, kind) => { b.push({ start: toHM(start), end: toHM(start + minutes), label, kind }); return start + minutes };
  let t = add(wake, 60, "Acordar e pequeno-almoço", "home");
  if (withExtraBlock && a.evening && a.evening.minutes) t = add(t, 120, "Bloco de " + (a.extra ? a.extra.label.toLowerCase() : "tarefas") + " (alivia as noites)", "intern");
  else t = add(t, 120, "Projeto pessoal ou estudo livre", "work");
  t = add(t, 60, "Almoço", "home");
  t = add(t, 90, "Preparar refeições da semana", "home");
  // The evening hangs from Monday's bedtime: review at 20:00 (earlier for early sleepers),
  // dinner and free time until it is time to read and go to bed.
  const bed = bedAfter(a, wake);
  const readStart = bed - 35;
  const review = Math.max(t, Math.min(toMin("20:00"), readStart - 30));
  if (review > t) add(t, review - t, "Livre", "free");
  const after = add(review, 30, "Revisão da semana na GoodLife", "work");
  if (readStart - after >= 20) add(after, readStart - after, "Jantar e tempo livre", "free");
  if (Math.max(after, readStart) + 20 <= bed) add(Math.max(after, readStart), 20, "Ler e preparar a segunda-feira", "rest");
  add(bed, (toMin(a.wake || "07:00") - bed + 2880) % 1440, "Dormir", "rest");
  return b;
}
