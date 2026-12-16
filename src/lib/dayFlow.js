// The day as it really goes: the gym at the time the workout started, a fixed gap after it
// (shower, getting to work), the work starting at the calculated time unless a real time was
// given, and the rest of the evening moving along with it. Stored per day in the routine
// document: actuals = { "2026-12-16": { gym: { start, end }, work: { start, end } } }.
import { shiftDay, todayKey } from "./dates.js";

export const BUFFER_OPTIONS = [15, 20, 30];
export const bufferOf = routineDoc => (BUFFER_OPTIONS.includes(Number(routineDoc && routineDoc.buffer)) ? Number(routineDoc.buffer) : 20);

const toM = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0) };
const pad = n => String(n).padStart(2, "0");
const toHM = m => { const x = Math.max(0, Math.min(24 * 60 - 1, Math.round(m))); return pad(Math.floor(x / 60)) + ":" + pad(x % 60) };
export const isWorkBlock = b => !!b && (b.kind === "work" || b.kind === "intern");
const sleepy = b => b.kind === "sleep" || /dormir|\bsono\b|deitar/i.test(String(b.label || "")) || (b.kind === "rest" && String(b.end) < String(b.start));

/**
 * Blocks of one day with the real times applied. Blocks that only fill time (home, free, rest)
 * give way; blocks after the work move later when it ends later; nothing passes bedtime.
 */
export function reflowDay(blocks, act, { buffer = 20 } = {}) {
  if (!act || (!(act.gym && act.gym.start) && !(act.work && (act.work.start || act.work.end)))) return blocks;
  const sleep = blocks.filter(sleepy);
  let list = blocks.filter(b => !sleepy(b)).map(b => ({ ...b, s: toM(b.start), e: toM(b.end) }));
  const bedRaw = sleep.length ? toM(sleep[0].start) : 24 * 60;
  const bed = bedRaw < 12 * 60 ? 24 * 60 : bedRaw;
  const anchors = [];

  let G = null;
  const gi = list.findIndex(b => b.kind === "gym");
  if (act.gym && act.gym.start && gi >= 0) {
    const g = list[gi];
    const s = toM(act.gym.start);
    const e = act.gym.end ? Math.max(s + 5, toM(act.gym.end)) : s + (g.e - g.s);
    G = { ...g, s, e, moved: true, actual: true };
    // the slot the gym left becomes free time
    list[gi] = s >= g.e || e <= g.s ? { kind: "free", label: "Livre", s: g.s, e: g.e, moved: true } : null;
    anchors.push(G);
    if (buffer > 0) anchors.push({ kind: "home", label: "Banho e deslocamento", s: G.e, e: G.e + buffer, gap: true, moved: true });
  }
  list = list.filter(Boolean);

  let delta = 0, oldEnd = null;
  const wi = list.findIndex(isWorkBlock);
  if (wi >= 0) {
    const w = list[wi];
    let s = w.s;
    if (G && G.s < w.s) s = G.e + buffer;            // trained before work: work starts after the gap
    if (act.work && act.work.start) s = toM(act.work.start);
    const e = act.work && act.work.end ? Math.max(s + 5, toM(act.work.end)) : s + (w.e - w.s);
    if (s !== w.s || e !== w.e) {
      list.splice(wi, 1);
      anchors.push({ ...w, s, e, moved: true, calculated: !(act.work && act.work.start) });
      delta = e - w.e;
      oldEnd = w.e;
    }
  }
  // work ending later pushes the evening; ending earlier leaves free time before it
  if (delta > 0) list = list.map(b => (b.s >= oldEnd ? { ...b, s: b.s + delta, e: b.e + delta, moved: true } : b));

  // the other blocks give way to the real times
  let out = [];
  for (const b of list) {
    let pieces = [[b.s, b.e]];
    for (const a of anchors) {
      pieces = pieces.flatMap(([x, y]) => (a.e <= x || a.s >= y ? [[x, y]] : [[x, Math.min(y, a.s)], [Math.max(x, a.e), y]].filter(([p, q]) => q - p >= 5)));
    }
    for (const [x, y] of pieces) out.push({ ...b, s: x, e: y });
  }
  out.push(...anchors);
  out = out.filter(b => b.s < bed).map(b => ({ ...b, e: Math.min(b.e, bed) })).filter(b => b.e - b.s >= 5).sort((a, b) => a.s - b.s);
  // neighbours that are the same block again become one
  const merged = [];
  for (const b of out) {
    const p = merged[merged.length - 1];
    if (p && p.label === b.label && p.kind === b.kind && p.e === b.s) p.e = b.e; else merged.push({ ...b });
  }
  return [...merged.map(({ s, e, ...b }) => ({ ...b, start: toHM(s), end: toHM(e) })), ...sleep];
}

/** Patch for the routine document setting one real time ("gym" or "work", "start" or "end"). */
export function actualPatch(routineDoc, day, what, field, hm) {
  const keepFrom = shiftDay(todayKey(), -2);
  const all = Object.fromEntries(Object.entries((routineDoc && routineDoc.actuals) || {}).filter(([k]) => k >= keepFrom));
  const dayAct = { ...(all[day] || {}) };
  const part = { ...(dayAct[what] || {}) };
  if (hm) part[field] = hm; else delete part[field];
  if (field === "start" && !hm) delete part.end;
  dayAct[what] = part;
  return { actuals: { ...all, [day]: dayAct } };
}

export const actualsFor = (routineDoc, day) => ((routineDoc && routineDoc.actuals) || {})[day] || null;
