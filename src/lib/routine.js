import { dayKey, nowHM } from "./dates.js";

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
  const p = activePeriod(routineDoc, dayKey(date));
  if (!p || !p.blocks) return [];
  const wd = date.getDay();
  if (wd === 6) return p.blocks.saturday || [];
  if (wd === 0) return p.blocks.sunday || [];
  return p.blocks.weekday || [];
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
  return { cur, next };
}

export const KINDS = [["home", "Casa e preparação"], ["work", "Trabalho / projetos"], ["intern", "Estágio"], ["gym", "Ginásio"], ["rest", "Descanso e leitura"], ["free", "Livre"]];
