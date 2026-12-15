// The year in review: one summary per area, from that year's records.
import { MONTHS } from "./dates.js";
import { sums } from "./finance.js";
import { screenSummary } from "./screenSync.js";
import { playedBetween } from "./games.js";

const inYear = (y, k) => String(k || "").slice(0, 4) === String(y);
const avg = xs => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
const r1 = x => (x == null ? null : Math.round(x * 10) / 10);
const r2 = x => Math.round((Number(x) || 0) * 100) / 100;

/**
 * data: { tx, workouts, weights, sleep, foodLog, media, deadlines, habits, habitLogs, projects,
 *         langSessions, studyItems, journal, people }
 */
export function yearRetro(data, year) {
  const y = String(year);
  const out = {};

  // money
  const tx = (data.tx || []).filter(t => inYear(y, t.date));
  const s = sums(tx);
  const cats = new Map();
  for (const t of tx) if (t.type === "out") cats.set(t.category, (cats.get(t.category) || 0) + (Number(t.amount) || 0));
  const months = MONTHS.map((name, i) => {
    const m = y + "-" + String(i + 1).padStart(2, "0");
    const ms = sums(tx.filter(t => t.date.slice(0, 7) === m));
    return { name, left: ms.in - ms.out - ms.invest, any: ms.in || ms.out };
  }).filter(m => m.any);
  out.money = tx.length ? {
    in: r2(s.in), out: r2(s.out), saved: r2(s.invest), left: r2(s.in - s.out - s.invest),
    top: [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cat, v]) => ({ cat, total: r2(v) })),
    bestMonth: months.length ? months.reduce((a, b) => (b.left > a.left ? b : a)).name : null
  } : null;

  // training
  const wos = (data.workouts || []).filter(w => inYear(y, w.date));
  const prs = new Map();
  for (const w of wos) for (const e of w.exercises || []) { const kg = Number(e.kg) || 0; if (kg && kg > (prs.get(e.name) || 0)) prs.set(e.name, kg) }
  const names = new Map();
  for (const w of wos) if (w.name) names.set(w.name, (names.get(w.name) || 0) + 1);
  out.training = wos.length ? {
    count: wos.length, minutes: wos.reduce((a, w) => a + (Number(w.durationMin) || 0), 0),
    favourite: [...names.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null,
    records: [...prs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, kg]) => ({ name, kg }))
  } : null;

  // body
  const kg = (data.weights || []).filter(w => inYear(y, w.date)).sort((a, b) => a.date.localeCompare(b.date));
  out.body = kg.length ? { first: Number(kg[0].kg), last: Number(kg[kg.length - 1].kg), change: r1(kg[kg.length - 1].kg - kg[0].kg), min: Math.min(...kg.map(w => Number(w.kg))), count: kg.length } : null;

  // sleep
  const sl = (data.sleep || []).filter(x => inYear(y, x.date) && Number(x.hours) > 0);
  const byMonth = MONTHS.map((name, i) => ({ name, a: avg(sl.filter(x => Number(x.date.slice(5, 7)) === i + 1).map(x => Number(x.hours))) })).filter(m => m.a != null);
  out.sleep = sl.length ? { nights: sl.length, avg: r1(avg(sl.map(x => Number(x.hours)))), seven: sl.filter(x => x.hours >= 7).length, bestMonth: byMonth.length ? byMonth.reduce((a, b) => (b.a > a.a ? b : a)).name : null } : null;

  // food
  const fl = (data.foodLog || []).filter(e => inYear(y, e.date));
  const days = new Map();
  for (const e of fl) { const t = days.get(e.date) || { k: 0, p: 0 }; t.k += Number(e.kcal) || 0; t.p += Number(e.protein) || 0; days.set(e.date, t) }
  out.food = days.size ? { days: days.size, kcal: Math.round(avg([...days.values()].map(t => t.k))), protein: Math.round(avg([...days.values()].map(t => t.p))) } : null;

  // library
  const done = (data.media || []).filter(m => m.status === "done" && inYear(y, m.finishedAt));
  out.library = done.length ? { count: done.length, items: done.sort((a, b) => String(a.finishedAt).localeCompare(String(b.finishedAt))).map(m => ({ title: m.title, type: m.type, rating: m.rating || 0 })) } : null;

  // deadlines handled (last time each was marked done)
  const dl = (data.deadlines || []).filter(x => inYear(y, x.lastDone));
  out.deadlines = dl.length ? { count: dl.length, items: dl.map(x => x.title) } : null;

  // habits
  const hl = (data.habitLogs || []).filter(l => inYear(y, l.date));
  const per = (data.habits || []).map(h => ({ name: h.name, count: hl.filter(l => l.habitId === h.id).length })).filter(h => h.count).sort((a, b) => b.count - a.count);
  out.habits = hl.length ? { ticks: hl.length, per } : null;

  // projects
  const pr = (data.projects || []).map(p => ({ name: p.name, hours: (p.log || []).filter(l => inYear(y, l.date)).reduce((a, l) => a + (Number(l.hours) || 0), 0), done: p.status === "done" })).filter(p => p.hours > 0).sort((a, b) => b.hours - a.hours);
  out.projects = pr.length ? { hours: r1(pr.reduce((a, p) => a + p.hours, 0)), per: pr } : null;

  // languages and studies
  const ls = (data.langSessions || []).filter(x => inYear(y, x.date));
  const st = (data.studyItems || []).filter(x => inYear(y, x.due) && x.status === "done");
  const grades = st.map(x => Number(x.grade)).filter(g => g > 0);
  out.learning = ls.length || st.length ? { langMinutes: ls.reduce((a, x) => a + (Number(x.minutes) || 0), 0), langDays: new Set(ls.map(x => x.date)).size, delivered: st.length, grade: grades.length ? r1(avg(grades)) : null } : null;

  // journal
  const jr = (data.journal || []).filter(j => inYear(y, j.date));
  const en = jr.map(j => Number(j.energy)).filter(Boolean);
  out.journal = jr.length ? { days: jr.length, energy: r1(avg(en)), best: jr.filter(j => Number(j.energy) === 5).length } : null;

  // people: gifts given whose occasion mentions the year
  const given = [];
  for (const p of data.people || []) for (const g of Array.isArray(p.gifts) ? p.gifts : []) if (g.status === "given" && String(g.occasion || "").includes(y)) given.push({ person: p.name, gift: g.name });
  out.people = given.length ? { given } : null;

  // screen time
  out.screen = screenSummary((data.screen || []).filter(x => inYear(y, x.date)));

  // games (Steam needs a snapshot before the year starts to count January)
  const played = playedBetween(data.games || [], y + "-01-01", y + "-12-31");
  const lolY = (data.games || []).filter(g => g.kind === "lol" && inYear(y, g.date));
  out.games = played.length ? { minutes: played.reduce((a, g) => a + g.minutes, 0), per: played.slice(0, 5), lol: lolY.length ? { matches: lolY.length, wins: lolY.filter(m => m.win).length } : null } : null;

  out.empty = !Object.values(out).some(Boolean);
  return out;
}
