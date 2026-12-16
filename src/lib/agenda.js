// The day as one agenda: routine blocks (soft, the plan), calendar events and timed tasks (hard,
// commitments). Finds clashes (a meeting over the gym), proposes where to move what was pushed
// out, and places untimed tasks in the free gaps, so the person only has to confirm.
import { parseDay, shiftDay, dayKey, pad } from "./dates.js";
import { blocksFor, isSleep } from "./routine.js";
import { dedupeEvents } from "./calendarSync.js";

export const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0) };
export const toHM = mins => { const v = ((Math.round(mins) % 1440) + 1440) % 1440; return pad(Math.floor(v / 60)) + ":" + pad(v % 60) };

/** Local day and minutes of a Date, ISO string ("…Z" or with offset) or local "YYYY-MM-DDTHH:MM". */
export function localParts(v) {
  if (!v) return null;
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return { day: v, min: 0, dateOnly: true };
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(v)) return { day: v.slice(0, 10), min: toMin(v.slice(11, 16)) };
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d)) return null;
  return { day: dayKey(d), min: d.getHours() * 60 + d.getMinutes() };
}

/**
 * Events of one day, clipped to it, in minutes from midnight. Multi-day events give each day
 * its part; all-day events are kept apart (they don't block time unless marked busy).
 * event: { id, title, start, end, allDay, busy, location, sourceId, calendarId, color }
 */
export function eventsOnDay(events, day) {
  const out = [], allDay = [];
  for (const e of dedupeEvents(events)) {
    const s = localParts(e.start), en = localParts(e.end || e.start);
    if (!s) continue;
    if (e.allDay || s.dateOnly) {
      const last = en && en.dateOnly && en.day > s.day ? shiftDay(en.day, -1) : (en ? en.day : s.day); // DTEND of all-day events is exclusive
      if (s.day <= day && day <= last) allDay.push(e);
      continue;
    }
    if (en.day < day || s.day > day) continue;
    const start = s.day < day ? 0 : s.min;
    const end = en.day > day ? 1440 : Math.max(en.min, start + 5);
    out.push({ ...e, kind: "event", startMin: start, endMin: end, start: toHM(start), end: end >= 1440 ? "24:00" : toHM(end), hard: e.busy !== false });
  }
  return { timed: out.sort((a, b) => a.startMin - b.startMin), allDay };
}

/** Tasks with a time on that day, as agenda items. */
export function timedTasks(tasks, day) {
  return (tasks || []).filter(t => !t.done && t.due === day && t.time).map(t => {
    const s = toMin(t.time);
    const e = s + (Number(t.minutes) || 30);
    return { id: t.id, title: t.title, kind: "task", task: t, startMin: s, endMin: Math.min(e, 1440), start: t.time, end: toHM(Math.min(e, 1439)), hard: true };
  });
}

/** Routine blocks as soft items (minutes, the sleep block cut at midnight). */
export function routineItems(routine, day) {
  const blocks = blocksFor(routine, parseDay(day));
  return blocks.map(b => {
    const s = toMin(b.start), e = toMin(b.end);
    return { ...b, kind: "block", block: b.kind || "home", startMin: s, endMin: e <= s ? 1440 : e, hard: false };
  });
}

const overlap = (a, b) => Math.max(0, Math.min(a.endMin, b.endMin) - Math.max(a.startMin, b.startMin));
const PROTECTED = { gym: "o treino", rest: "o descanso", intern: "o estágio", work: "o trabalho" };

/** Stretches of the waking day with nothing at all in them (no routine block, no commitment). */
export function openGaps(items, dayStart, dayEnd, minLen = 30) {
  const spans = items.map(i => [Math.max(dayStart, i.startMin), Math.min(dayEnd, i.endMin)]).filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  const out = [];
  let cur = dayStart;
  for (const [s, e] of spans) { if (s - cur >= minLen) out.push({ startMin: cur, endMin: s }); cur = Math.max(cur, e) }
  if (dayEnd - cur >= minLen) out.push({ startMin: cur, endMin: dayEnd });
  return out;
}

/** Gaps between busy things where something can be placed, within the waking day. */
export function freeSlots(items, dayStart, dayEnd, minLen = 15) {
  const busy = items.filter(i => i.hard || ["work", "intern", "gym"].includes(i.block) || (i.kind === "block" && isSleep(i)))
    .map(i => [Math.max(dayStart, i.startMin), Math.min(dayEnd, i.endMin)]).filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  const out = [];
  let cur = dayStart;
  for (const [s, e] of busy) { if (s - cur >= minLen) out.push({ startMin: cur, endMin: s }); cur = Math.max(cur, e) }
  if (dayEnd - cur >= minLen) out.push({ startMin: cur, endMin: dayEnd });
  return out;
}

/**
 * The whole day: items in time order, clashes between commitments and the plan with a
 * proposal for each, the free gaps, and where untimed tasks could go.
 */
/**
 * Where an item (a routine block or a commitment) of `len` minutes could go on that day:
 * free spaces between wake and bed with everything else in place, earliest first.
 * Each space gives up to two options (its start, and its end minus the length). Past times are
 * left out when `nowMin` is given. Returns [{ start, end }].
 */
export function placeOptions(agenda, item, len, nowMin = null, max = 8) {
  const wake = toMin(agenda.wake), bed = toMin(agenda.bed);
  const others = agenda.items.filter(x => x !== item && !(x.kind === item.kind && x.id && x.id === item.id));
  const out = [];
  for (const g of freeSlots(others, wake, bed, len)) {
    const from = nowMin != null ? Math.max(g.startMin, Math.ceil((nowMin + 5) / 5) * 5) : g.startMin;
    if (g.endMin - from < len) continue;
    out.push({ startMin: from, endMin: from + len });
    if (g.endMin - len > from + 30) out.push({ startMin: g.endMin - len, endMin: g.endMin });
  }
  return out.filter(o => o.startMin !== item.startMin).slice(0, max).map(o => ({ start: toHM(o.startMin), end: toHM(o.endMin) }));
}

export function dayAgenda({ routine, events = [], tasks = [], config = {} }, day, now = null) {
  const blocks = routineItems(routine, day);
  const { timed, allDay } = eventsOnDay(events, day);
  const tt = timedTasks(tasks, day);
  const hard = [...timed, ...tt];
  const sleep = blocks.find(b => isSleep(b));
  const wake = (() => {
    const prev = routineItems(routine, shiftDay(day, -1)).find(b => isSleep(b));
    const planned = prev ? toMin(prev.end) : 7 * 60;
    // up earlier than planned (a morning workout): the day starts with the first block
    const first = blocks.filter(b => !isSleep(b)).reduce((m, b) => Math.min(m, b.startMin), planned);
    return first;
  })();
  const bed = sleep ? toMin(sleep.start) : 23 * 60;
  const items = [...blocks.filter(b => b !== sleep), ...hard].sort((a, b) => a.startMin - b.startMin || (a.hard ? -1 : 1));

  // clashes: a commitment over a protected block
  const clashes = [];
  for (const h of hard) {
    for (const b of blocks) {
      const key = isSleep(b) ? "rest" : b.block;
      if (!PROTECTED[key] || overlap(h, b) < 10) continue;
      if (key === "work" || key === "intern") { clashes.push({ item: h, block: b, kind: key, text: h.title + " coincide durante " + PROTECTED[key] + "." }); continue }
      if (key === "rest") { clashes.push({ item: h, block: b, kind: "sleep", text: h.title + " acaba depois da hora de deitar (" + b.start + ")." }); continue }
      const len = b.endMin - b.startMin;
      const gaps = freeSlots(items.filter(x => x !== b), wake, bed, len);
      const after = gaps.find(g => g.startMin >= b.startMin && g.endMin - g.startMin >= len);
      const before = [...gaps].reverse().find(g => g.endMin <= b.startMin && g.endMin - g.startMin >= len);
      const pick = after || before;
      clashes.push({
        item: h, block: b, kind: "gym",
        move: pick ? { start: toHM(after ? pick.startMin : pick.endMin - len), end: toHM(after ? pick.startMin + len : pick.endMin) } : null,
        text: h.title + " (" + h.start + "–" + h.end + ") coincide com " + PROTECTED[key] + (pick ? ". Dá para treinar das " + toHM(after ? pick.startMin : pick.endMin - len) + " às " + toHM(after ? pick.startMin + len : pick.endMin) + "." : ". Hoje não há outro espaço: passa o treino para amanhã.")
      });
    }
  }

  // Open time: nothing planned at all, plus blocks the routine marks as free time.
  const gaps = openGaps(items, wake, bed);
  // untimed tasks due today (or late) placed in open time, most urgent first, not in the
  // first half hour after waking nor the last half hour before bed
  const from = Math.max(wake + 30, now ? now.getHours() * 60 + now.getMinutes() + 10 : 0);
  const room = [...gaps, ...blocks.filter(b => b.block === "free").map(b => ({ startMin: b.startMin, endMin: b.endMin }))]
    .map(g => ({ startMin: Math.max(g.startMin, from), endMin: Math.min(g.endMin, bed - 30) }))
    .filter(g => g.endMin - g.startMin >= 20)
    .sort((a, b) => a.startMin - b.startMin);
  const fit = [];
  for (const g of room) {
    // cut out commitments inside free blocks
    let cur = g.startMin;
    for (const h of hard.filter(x => x.endMin > g.startMin && x.startMin < g.endMin).sort((a, b) => a.startMin - b.startMin)) {
      if (h.startMin - cur >= 20) fit.push({ startMin: cur, endMin: h.startMin });
      cur = Math.max(cur, h.endMin);
    }
    if (g.endMin - cur >= 20) fit.push({ startMin: cur, endMin: g.endMin });
  }
  const pending = (tasks || []).filter(t => !t.done && !t.time && t.due && t.due <= day).sort((a, b) => a.due.localeCompare(b.due));
  const proposals = [];
  for (const t of pending) {
    const len = Number(t.minutes) || 30;
    const g = fit.find(x => x.endMin - x.startMin >= len);
    if (!g) continue;
    proposals.push({ task: t, start: toHM(g.startMin), end: toHM(g.startMin + len) });
    g.startMin += len + 10;
  }

  return { day, items, allDay, clashes, free: freeSlots(items, wake, bed), gaps, proposals, wake: toHM(wake), bed: toHM(bed) };
}

/** Busy minutes in a range of days, to show a week at a glance. */
export function weekLoad(ctx, fromDay, days = 7) {
  return Array.from({ length: days }, (_, i) => {
    const day = shiftDay(fromDay, i);
    const a = dayAgenda(ctx, day);
    const busy = a.items.filter(x => x.hard).reduce((s, x) => s + (x.endMin - x.startMin), 0);
    return { day, busy, events: a.items.filter(x => x.kind === "event").length, clashes: a.clashes.filter(c => c.kind !== "work" && c.kind !== "intern").length };
  });
}
