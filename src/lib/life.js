// The rest of the map: personal habits, people, side projects and a one-line journal.
import { parseDay, shiftDay, todayKey } from "./dates.js";

/* ---------- habits ---------- */
/** Is the habit planned for this day? days: weekdays 0–6 (empty = every day). */
export const habitOn = (h, day) => !h.days || !h.days.length || h.days.includes(parseDay(day).getDay());
export const habitLogId = (day, habitId) => day + "_" + habitId;

/** Days in a row it was done, counting only planned days; today counts once done. */
export function habitStreak(h, logs, today = todayKey()) {
  const done = new Set((logs || []).filter(l => l.habitId === h.id).map(l => l.date));
  let n = 0, day = today;
  if (!done.has(today)) day = shiftDay(today, -1);
  for (let i = 0; i < 400; i++, day = shiftDay(day, -1)) {
    if (!habitOn(h, day)) continue;
    if (!done.has(day)) break;
    n++;
  }
  return n;
}

/** Share of planned days done in the last `days` days. */
export function habitRate(h, logs, today = todayKey(), days = 28) {
  const done = new Set((logs || []).filter(l => l.habitId === h.id).map(l => l.date));
  let planned = 0, hit = 0;
  for (let i = 0; i < days; i++) {
    const day = shiftDay(today, -i);
    if (h.createdAt && day < String(h.createdAt).slice(0, 10)) break;
    if (!habitOn(h, day)) continue;
    planned++; if (done.has(day)) hit++;
  }
  return planned ? hit / planned : 0;
}

/* ---------- people ---------- */
/** Next birthday from "MM-DD" or a full date: { day, days }. */
export function nextBirthday(birthday, today = todayKey()) {
  const md = String(birthday || "").slice(-5);
  if (!/^\d{2}-\d{2}$/.test(md)) return null;
  let y = Number(today.slice(0, 4));
  let day = y + "-" + md;
  if (day < today) day = (y + 1) + "-" + md;
  return { day, days: Math.round((parseDay(day) - parseDay(today)) / 86400000) };
}

/** Birthdays in the next `within` days, soonest first. */
export function upcomingBirthdays(people, today = todayKey(), within = 14) {
  return (people || []).map(p => ({ ...p, bd: nextBirthday(p.birthday, today) })).filter(p => p.bd && p.bd.days <= within).sort((a, b) => a.bd.days - b.bd.days);
}

/** People not contacted for longer than the rhythm chosen for them. */
export function dueContacts(people, today = todayKey()) {
  return (people || []).filter(p => Number(p.everyDays) > 0).map(p => {
    const since = p.lastContact ? Math.round((parseDay(today) - parseDay(p.lastContact)) / 86400000) : Infinity;
    return { ...p, since };
  }).filter(p => p.since >= Number(p.everyDays)).sort((a, b) => b.since - a.since);
}

/* ---------- projects ---------- */
/** Hours given to a project this week (Monday to Sunday). */
export function projectHoursWeek(p, today = todayKey()) {
  const wd = (parseDay(today).getDay() + 6) % 7;
  const monday = shiftDay(today, -wd);
  return (p.log || []).filter(l => l.date >= monday && l.date <= today).reduce((a, l) => a + (Number(l.hours) || 0), 0);
}

/* ---------- journal ---------- */
/**
 * Energy against sleep: the average energy on days after 7 h or more of sleep, and after less.
 * Needs at least 3 days on each side. { rested, short, n } or null.
 */
export function energyBySleep(journal, sleep) {
  const hours = new Map((sleep || []).map(s => [s.date, Number(s.hours) || 0]));
  const a = [], b = [];
  for (const j of journal || []) {
    const h = hours.get(j.date);
    if (!h || !j.energy) continue;
    (h >= 7 ? a : b).push(Number(j.energy));
  }
  if (a.length < 3 || b.length < 3) return null;
  const avg = xs => Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10;
  return { rested: avg(a), short: avg(b), n: a.length + b.length };
}
