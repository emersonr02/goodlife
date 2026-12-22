// One-day changes to the routine: a block moved to another time, or skipped (to: null).
// Saved in config/routine.overrides[day]; overrides older than yesterday are dropped.
import { dayKey, shiftDay, todayKey } from "./dates.js";
import { activePeriod, isSleep, routinePeriods } from "./routine.js";

export function routineMovePatch(routineDoc, day, block, to) {
  const doc = routineDoc || {};
  const keep = Object.fromEntries(Object.entries(doc.overrides || {}).filter(([k]) => k >= shiftDay(todayKey(), -1)));
  const list = keep[day] || [];
  const prev = list.find(m => m.label === block.label);
  const others = list.filter(m => m !== prev);
  const move = { label: block.label, start: prev ? prev.start : block.start, to: to ? { start: to.start, end: to.end } : null };
  return { overrides: { ...keep, [day]: [...others, move] } };
}

/** The gym was taken off this day ("amanhã não treino"), so nothing should ask for a workout. */
export function gymOff(routineDoc, date) {
  const moves = (routineDoc && routineDoc.overrides && routineDoc.overrides[dayKey(date)]) || [];
  if (!moves.some(m => m.to === null)) return false;
  const p = activePeriod(routineDoc, dayKey(date)), wd = date.getDay();
  const base = (p && p.blocks && (wd === 6 ? p.blocks.saturday : wd === 0 ? p.blocks.sunday : p.blocks.weekday)) || [];
  return base.some(b => b.kind === "gym" && moves.some(m => m.to === null && m.label === b.label && m.start === b.start));
}

/** The routine's own block (before one-day moves and real times) that a shown block came from. */
export function baseBlockOf(routineDoc, date, shown) {
  const p = activePeriod(routineDoc, dayKey(date));
  if (!p || !p.blocks) return null;
  const wd = date.getDay();
  const list = (wd === 6 ? p.blocks.saturday : wd === 0 ? p.blocks.sunday : p.blocks.weekday) || [];
  const same = list.filter(b => b.label === shown.label && (b.kind || "") === (shown.kind || b.kind || ""));
  if (!same.length) return null;
  const m = x => { const [h, mm] = String(x).split(":").map(Number); return h * 60 + mm };
  return same.slice().sort((a, b) => Math.abs(m(a.start) - m(shown.start)) - Math.abs(m(b.start) - m(shown.start)))[0];
}

/** Changes a block in the routine itself, for every day of the same type (weekday, Saturday or Sunday). */
export function routineBlockPatch(routineDoc, date, base, to) {
  const periods = routinePeriods(routineDoc).map(p => ({ ...p, blocks: { ...p.blocks } }));
  const p = activePeriod({ periods }, dayKey(date));
  if (!p) return null;
  const wd = date.getDay();
  const type = wd === 6 ? "saturday" : wd === 0 ? "sunday" : "weekday";
  p.blocks[type] = (p.blocks[type] || []).map(b => (b.label === base.label && b.start === base.start ? { ...b, start: to.start, end: to.end } : b))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0)).sort((a, b) => (isSleep(a) ? 1 : 0) - (isSleep(b) ? 1 : 0));
  return { periods };
}
