// The phone's own calendar (Android). Every account added to the phone shows up here:
// Google, Outlook/Exchange (through the Outlook or Samsung app), Samsung, iCloud via apps,
// so this one permission covers most people without any sign-in inside GoodLife.
import { isNative } from "./bridge.js";
import { parseDay, shiftDay, todayKey } from "../lib/dates.js";
import { fromDevice, isGoodLifeCalendar, plannedEvents, reconcile, markFor, keyOf } from "../lib/calendarSync.js";

const PREF = "goodlife-device-calendars";
// Await the module, never a plugin proxy (a proxy answers "then" and the promise never settles).
const mod = () => import("@ebarooni/capacitor-calendar");

export const deviceCalendarSupported = () => isNative();

/** { on, ids: [calendar ids] | null (all), last: ISO } kept per device. */
export function devicePrefs() {
  try { return { on: false, ids: null, last: "", ...JSON.parse(localStorage.getItem(PREF) || "{}") } } catch (_) { return { on: false, ids: null, last: "" } }
}
export function setDevicePrefs(p) {
  try { localStorage.setItem(PREF, JSON.stringify({ ...devicePrefs(), ...p })) } catch (_) { /* storage blocked */ }
}

export async function askCalendarAccess() {
  const C = (await mod()).CapacitorCalendar;
  const r = await C.requestReadOnlyCalendarAccess();
  return r && r.result === "granted";
}

export async function deviceCalendars() {
  const C = (await mod()).CapacitorCalendar;
  const { result } = await C.listCalendars();
  return (result || []).map(c => ({ id: String(c.id), name: c.title || c.internalTitle || "Calendário", account: c.accountName || "", color: c.color || null, visible: c.visible !== false }));
}

/** Events of the chosen calendars from a week ago to `days` ahead, in the shared shape. */
export async function deviceEvents(ids = null, days = 90) {
  const C = (await mod()).CapacitorCalendar;
  const cals = await deviceCalendars();
  const names = new Map(cals.map(c => [c.id, c.name]));
  // GoodLife's own calendar (where it publishes the plan) is never read back as commitments.
  const own = new Set(cals.filter(c => isGoodLifeCalendar(c.name)).map(c => c.id));
  const want = new Set((ids ? ids.map(String) : cals.filter(c => c.visible).map(c => c.id)).filter(id => !own.has(id)));
  const from = parseDay(shiftDay(todayKey(), -7)).getTime();
  const to = parseDay(shiftDay(todayKey(), days)).getTime();
  const { result } = await C.listEventsInRange({ from, to });
  return (result || []).filter(e => want.has(String(e.calendarId))).map(e => fromDevice(e, names.get(String(e.calendarId)) || "")).filter(Boolean);
}

/** Puts a GoodLife commitment in the phone's default calendar (asks for write access once). */
export async function addToDeviceCalendar({ title, start, end, location = "" }) {
  const C = (await mod()).CapacitorCalendar;
  const r = await C.requestFullCalendarAccess();
  if (!r || r.result !== "granted") return false;
  await C.createEvent({ title, location, startDate: new Date(start).getTime(), endDate: new Date(end).getTime(), isAllDay: false });
  return true;
}

/**
 * The calendar GoodLife writes to: an existing one called "GoodLife" (best: a Google calendar
 * created on calendar.google.com, so it syncs everywhere), otherwise a new one on the phone.
 */
export async function ownCalendar() {
  const C = (await mod()).CapacitorCalendar;
  const cals = await deviceCalendars();
  const mine = cals.find(c => isGoodLifeCalendar(c.name));
  if (mine) return { id: mine.id, name: mine.name, account: mine.account, created: false };
  const r = await C.createCalendar({ title: "Avida", color: "#0e9f6e" });
  return { id: String(r.id), name: "Avida", account: "telemóvel", created: true };
}

/** Puts the plan in the GoodLife calendar for the next `days` days. { created, removed, calendar } */
export async function publishPlan(d, days = 14) {
  const C = (await mod()).CapacitorCalendar;
  const r0 = await C.requestFullCalendarAccess();
  if (!r0 || r0.result !== "granted") throw new Error("Sem permissão para escrever no calendário.");
  const cal = await ownCalendar();
  const today = todayKey();
  const from = parseDay(shiftDay(today, -1)).getTime();
  const to = parseDay(shiftDay(today, days + 1)).getTime();
  const { result } = await C.listEventsInRange({ from, to });
  const existing = (result || []).filter(e => String(e.calendarId) === cal.id).map(e => ({ id: String(e.id), key: keyOf(e.description), title: e.title, start: e.startDate, end: e.endDate }))
    .filter(e => e.key);
  const wanted = plannedEvents({ routine: d.routine, config: d.config || {}, events: d.events, workouts: d.workouts }, today, days);
  const plan = reconcile(wanted, existing, Date.now());
  if (plan.remove.length) await C.deleteEventsById({ ids: plan.remove });
  for (const w of plan.create) {
    await C.createEvent({ calendarId: cal.id, title: w.title, startDate: w.start, endDate: w.end, isAllDay: w.allDay, location: w.location || undefined, description: markFor(w.key) + "\nCriado pela Avida. Alterações aqui são substituídas.", alerts: [] });
  }
  setDevicePrefs({ published: new Date().toISOString() });
  return { created: plan.create.length, removed: plan.remove.length, calendar: cal };
}
