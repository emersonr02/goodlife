// One-day changes to the routine: a block moved to another time, or skipped (to: null).
// Saved in config/routine.overrides[day]; overrides older than yesterday are dropped.
import { shiftDay, todayKey } from "./dates.js";

export function routineMovePatch(routineDoc, day, block, to) {
  const doc = routineDoc || {};
  const keep = Object.fromEntries(Object.entries(doc.overrides || {}).filter(([k]) => k >= shiftDay(todayKey(), -1)));
  const list = keep[day] || [];
  const prev = list.find(m => m.label === block.label);
  const others = list.filter(m => m !== prev);
  const move = { label: block.label, start: prev ? prev.start : block.start, to: to ? { start: to.start, end: to.end } : null };
  return { overrides: { ...keep, [day]: [...others, move] } };
}
