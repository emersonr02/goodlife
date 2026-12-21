// Routine changes asked in words ("passe o treino para depois do trabalho", "semana que vem treino
// às 7h antes do trabalho", "amanhã não treino"): the AI says what and when, the app works out the
// times with its own rules (gap after work, block lengths) as one-day moves of the routine.
import { blocksFor } from "./routine.js";
import { isWorkBlock, bufferOf } from "./dayFlow.js";
import { routineMovePatch } from "./routineMoves.js";
import { parseDay, shiftDay, todayKey } from "./dates.js";

const toM = hm => { const [h, m] = String(hm).split(":").map(Number); return h * 60 + (m || 0) };
const toHM = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const okDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
const okHM = s => /^\d{1,2}:\d{2}$/.test(String(s || ""));

/** One item per day changed: { day, block, to (null = removed), text }. Days without the block are left out. */
export function planRoutineChanges(routine, changes, today = todayKey()) {
  const buffer = bufferOf(routine);
  const out = [];
  for (const c of changes || []) {
    if (!c || !okDay(c.from)) continue;
    const to = okDay(c.to) && c.to >= c.from ? c.to : c.from;
    for (let day = c.from < today ? today : c.from; day <= to; day = shiftDay(day, 1)) {
      const blocks = blocksFor(routine, parseDay(day));
      const gym = blocks.find(b => b.kind === "gym");
      const work = blocks.find(isWorkBlock);
      const wd = parseDay(day).getDay();
      if (c.action === "skip_gym" && gym) out.push({ day, block: gym, to: null, text: "sem treino" });
      if (c.action === "gym_days" && gym && (c.days || []).length && !c.days.includes(wd)) out.push({ day, block: gym, to: null, text: "sem treino (fora dos dias escolhidos)" });
      if (c.action === "move_gym" && gym) {
        const len = toM(gym.end) - toM(gym.start);
        let s = okHM(c.start) ? toM(c.start) : null;
        if (s == null && c.relative === "after_work" && work) s = toM(work.end) + buffer;
        if (s == null && c.relative === "before_work" && work) s = toM(work.start) - buffer - len;
        if (s == null) continue;
        const e = okHM(c.end) && toM(c.end) > s ? toM(c.end) : s + len;
        out.push({ day, block: gym, to: { start: toHM(s), end: toHM(e) }, text: "treino " + toHM(s) + "–" + toHM(e) });
      }
      if (c.action === "move_work" && work) {
        const len = toM(work.end) - toM(work.start);
        const s = okHM(c.start) ? toM(c.start) : okHM(c.end) ? toM(c.end) - len : toM(work.start);
        const e = okHM(c.end) ? toM(c.end) : s + len;
        out.push({ day, block: work, to: { start: toHM(s), end: toHM(e) }, text: "trabalho " + toHM(s) + "–" + toHM(e) });
      }
    }
  }
  return out;
}

/** The routine patch for all the changes (one-day moves; the routine itself stays as it is). */
export function routineChangesPatch(routine, items) {
  let doc = { ...(routine || {}) };
  for (const it of items) doc = { ...doc, ...routineMovePatch(doc, it.day, it.block, it.to) };
  return { overrides: doc.overrides || {} };
}
