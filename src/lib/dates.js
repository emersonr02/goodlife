// Date helpers. Days are kept as local "YYYY-MM-DD" strings and months as "YYYY-MM",
// so they sort as text and never shift with time zones.

export const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const WEEKDAYS_LONG = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export const pad = n => String(n).padStart(2, "0");
export const monthKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1);
export const dayKey = d => monthKey(d) + "-" + pad(d.getDate());
export const todayKey = () => dayKey(new Date());
export const currentMonthKey = () => monthKey(new Date());

/** Date at local noon for a "YYYY-MM-DD" key (noon avoids DST edge cases). */
export function parseDay(k) {
  const [y, m, d] = String(k).split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
export function daysIn(mKey) {
  const [y, m] = mKey.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}
export function shiftMonth(mKey, delta) {
  const [y, m] = mKey.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
}
export function shiftDay(k, delta) {
  const d = parseDay(k);
  d.setDate(d.getDate() + delta);
  return dayKey(d);
}
export function dateOf(mKey, day) {
  const [y, m] = mKey.split("-").map(Number);
  return new Date(y, m - 1, day, 12);
}
export function monthLabel(mKey) {
  const [y, m] = mKey.split("-").map(Number);
  return MONTHS[m - 1] + " " + y;
}
export const monthName = mKey => MONTHS[Number(mKey.slice(5, 7)) - 1];
export const fmtDate = k => String(k || "").split("-").reverse().join("/");
export const fmtShort = k => { const d = parseDay(k); return d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3) };
export function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return dayKey(x);
}
export function nowHM() {
  const d = new Date();
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
}
export function daysBetween(a, b) {
  return Math.round((parseDay(b) - parseDay(a)) / 86400000);
}
export function ageFrom(birthDate, ref = new Date()) {
  if (!birthDate) return null;
  const b = parseDay(birthDate);
  if (Number.isNaN(b.getTime())) return null;
  // Born on 29 February: outside leap years the birthday is the last day of February.
  const bDay = Math.min(b.getDate(), new Date(ref.getFullYear(), b.getMonth() + 1, 0).getDate());
  let a = ref.getFullYear() - b.getFullYear();
  if (ref.getMonth() < b.getMonth() || (ref.getMonth() === b.getMonth() && ref.getDate() < bDay)) a--;
  return a;
}
