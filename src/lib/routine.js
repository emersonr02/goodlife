import { dayKey, nowHM } from "./dates.js";
import { bufferOf, reflowDay } from "./dayFlow.js";

/**
 * The routine document holds one or more periods, each valid between two dates.
 * Old documents (blocks at the top level) are read as a single open-ended period.
 */
export function routinePeriods(routineDoc) {
  if (!routineDoc) return [];
  if (Array.isArray(routineDoc.periods) && routineDoc.periods.length) return routineDoc.periods;
  if (routineDoc.blocks) {
    return [{ id: "main", name: "Rotina", validFrom: "", validUntil: routineDoc.validUntil || "",
      note: routineDoc.note || "", weekdayNote: routineDoc.weekdayNote || "", blocks: routineDoc.blocks }];
  }
  return [];
}

export function activePeriod(routineDoc, dKey) {
  const ps = routinePeriods(routineDoc);
  const hit = ps.find(p => (!p.validFrom || p.validFrom <= dKey) && (!p.validUntil || dKey <= p.validUntil));
  return hit || ps[ps.length - 1] || null;
}

export function blocksFor(routineDoc, date) {
  const key = dayKey(date);
  const p = activePeriod(routineDoc, key);
  if (!p || !p.blocks) return [];
  const wd = date.getDay();
  const base = wd === 6 ? p.blocks.saturday || [] : wd === 0 ? p.blocks.sunday || [] : p.blocks.weekday || [];
  const moves = (routineDoc && routineDoc.overrides && routineDoc.overrides[key]) || [];
  const planned = moves.length ? applyMoves(base, moves) : base;
  const act = routineDoc && routineDoc.actuals && routineDoc.actuals[key];
  return act ? reflowDay(planned, act, { buffer: bufferOf(routineDoc) }) : planned;
}

/**
 * One-day changes to the plan, e.g. the gym moved because of a meeting:
 * moves = [{ label, start, end, to: { start, end } | null }] (null = skipped that day).
 */
export function applyMoves(blocks, moves) {
  const out = [];
  for (const b of blocks) {
    const m = moves.find(x => x.label === b.label && x.start === b.start);
    if (!m) { out.push(b); continue }
    if (m.to) out.push({ ...b, start: m.to.start, end: m.to.end, moved: true });
  }
  return out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0)).sort((a, b) => (isSleep(a) ? 1 : 0) - (isSleep(b) ? 1 : 0));
}

export function inBlock(b, hm) {
  if (!b.end || !b.start) return false;
  if (b.end > b.start) return hm >= b.start && hm < b.end;
  return hm >= b.start || hm < b.end;
}

export function currentAndNext(routineDoc, date, hm = nowHM()) {
  const list = blocksFor(routineDoc, date);
  let cur = null, next = null;
  for (let i = 0; i < list.length; i++) {
    if (inBlock(list[i], hm)) { cur = list[i]; next = list[i + 1] || null; break }
  }
  if (!cur) next = list.find(b => b.start > hm) || null;
  // During the night (the last block crosses midnight) what comes next is the first block of the
  // morning: today's after midnight, tomorrow's before it.
  if (cur && !next && list.length > 1 && cur.end < cur.start) {
    if (hm < cur.end) next = list[0];
    else next = blocksFor(routineDoc, new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 12))[0] || null;
  }
  return { cur, next };
}

export const KINDS = [["home", "Casa e preparação"], ["work", "Trabalho / projetos"], ["intern", "Estágio"], ["gym", "Ginásio"], ["rest", "Descanso e leitura"], ["free", "Livre"]];

/**
 * A routine period that ends soon (or already ended) with nothing planned after it, e.g. an
 * internship until 28 February: { name, until, daysLeft, ended } or null.
 */
export function routineEnding(routineDoc, today, warnDays = 14) {
  const ps = routinePeriods(routineDoc);
  if (!ps.length) return null;
  const cur = ps.find(p => (!p.validFrom || p.validFrom <= today) && (!p.validUntil || today <= p.validUntil)) || ps[ps.length - 1];
  if (!cur.validUntil) return null;
  if (ps.some(p => p !== cur && (p.validFrom || "") > cur.validUntil)) return null;
  const daysLeft = Math.round((new Date(cur.validUntil + "T12:00") - new Date(today + "T12:00")) / 864e5);
  if (daysLeft > warnDays) return null;
  return { name: cur.name || "Rotina", until: cur.validUntil, daysLeft, ended: daysLeft < 0 };
}

/**
 * The night's sleep block: kind "sleep", a label like "Dormir" or "Sono", or a rest block
 * that crosses midnight (so renaming the block keeps bedtime, the sleep guess and the agenda).
 */
export function isSleep(b) {
  if (!b) return false;
  if (b.kind === "sleep") return true;
  if (/dormir|\bsono\b|deitar/i.test(String(b.label || ""))) return true;
  return b.kind === "rest" && String(b.end || "") < String(b.start || "") && String(b.start || "") >= "20:00";
}
