// What the watch already measures, through Android's Health Connect: sleep, steps and weight.
// Pure functions that turn Health Connect records into GoodLife documents.
import { dayKey } from "./dates.js";

const AWAKE_STAGES = new Set([1, 3, 7]); // awake, out of bed, awake in bed
const hm = d => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
const at = v => (v instanceof Date ? v : new Date(v));

/** Minutes actually asleep in a session: its sleep stages, or the whole session without them. */
export function asleepMinutes(rec) {
  const st = (rec.stages || []).filter(s => !AWAKE_STAGES.has(Number(s.stage)));
  if (st.length) return Math.round(st.reduce((a, s) => a + (at(s.endTime) - at(s.startTime)), 0) / 60000);
  return Math.round((at(rec.endTime) - at(rec.startTime)) / 60000);
}

/**
 * One night per wake-up day: the longest session that ends that day (naps under 3 h are left
 * out when there is a real night). { date, month, hours, bed, wake, source }
 */
export function nightsFrom(records) {
  const byDay = new Map();
  for (const r of records || []) {
    if (!r || !r.startTime || !r.endTime) continue;
    const end = at(r.endTime), start = at(r.startTime);
    const mins = asleepMinutes(r);
    if (mins < 60) continue;
    const day = dayKey(end);
    const cur = byDay.get(day);
    if (!cur || mins > cur.mins) byDay.set(day, { mins, start, end });
  }
  return [...byDay.entries()].map(([date, n]) => ({
    date, month: date.slice(0, 7), hours: Math.round((n.mins / 60) * 100) / 100, bed: hm(n.start), wake: hm(n.end), source: "health-connect"
  })).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Steps per local day. { date, steps, source, origin }
 * - Several apps can write steps (the phone and the watch app): adding them up counts the same
 *   walk twice, so each day takes the app with the most steps, which is what the watch shows.
 * - A record that crosses midnight is split between the two days by time.
 */
export function stepsFrom(records) {
  const byDay = new Map(); // day -> Map(origin -> steps)
  const add = (day, origin, n) => {
    if (!byDay.has(day)) byDay.set(day, new Map());
    const m = byDay.get(day);
    m.set(origin, (m.get(origin) || 0) + n);
  };
  for (const r of records || []) {
    if (!r || !r.startTime) continue;
    const count = Number(r.count) || 0;
    const origin = (r.metadata && r.metadata.dataOrigin) || "?";
    const s = at(r.startTime), e = r.endTime ? at(r.endTime) : s;
    const midnight = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1);
    if (e > midnight && e > s) {
      const first = Math.round((count * (midnight - s)) / (e - s));
      add(dayKey(s), origin, first);
      add(dayKey(midnight), origin, count - first);
    } else add(dayKey(s), origin, count);
  }
  return [...byDay.entries()].map(([date, m]) => {
    const [origin, steps] = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    return { date, steps: Math.round(steps), source: "health-connect", origin };
  }).sort((a, b) => a.date.localeCompare(b.date));
}

/** The last weight of each day, in kg. { date, kg, source } */
export function weightsFrom(records) {
  const byDay = new Map();
  for (const r of records || []) {
    if (!r || !r.time || !r.weight) continue;
    const t = at(r.time), w = r.weight;
    const kg = w.unit === "gram" ? w.value / 1000 : w.unit === "pound" ? w.value * 0.45359237 : Number(w.value);
    const day = dayKey(t), cur = byDay.get(day);
    if (!cur || t > cur.t) byDay.set(day, { t, kg: Math.round(kg * 10) / 10 });
  }
  return [...byDay.entries()].map(([date, x]) => ({ date, kg: x.kg, source: "health-connect" })).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * What to write: steps always (they only grow during the day); sleep and weight only for days
 * the person has not logged by hand. Returns [[path, data]].
 */
/** A night typed by hand (not the watch, not the one-tap guess from the routine). */
export const sleepKeptByHand = (sleep, date) => (sleep || []).some(x => x.date === date && x.source !== "health-connect" && x.source !== "rotina");

export function healthWrites({ nights, steps, weights }, existing) {
  const out = [];
  const manual = (list, date) => (list || []).some(x => x.date === date && x.source !== "health-connect");
  const same = (list, date, k, v) => (list || []).some(x => x.date === date && x[k] === v);
  for (const n of nights) if (!sleepKeptByHand(existing.sleep, n.date) && !same(existing.sleep, n.date, "hours", n.hours)) out.push(["sleep/" + n.date, n]);
  for (const s of steps) if (!same(existing.steps, s.date, "steps", s.steps)) out.push(["steps/" + s.date, { ...s, syncedAt: new Date().toISOString() }]);
  for (const w of weights) if (!manual(existing.weights, w.date) && !same(existing.weights, w.date, "kg", w.kg)) out.push(["weights/" + w.date, w]);
  return out;
}
